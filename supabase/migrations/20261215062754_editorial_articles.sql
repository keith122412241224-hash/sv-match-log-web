begin;
set local lock_timeout = '3s';

-- Standalone editorial copy. Weekly releases, their publication guard and their
-- permissions are unchanged. A chart stores a public slug only, never facts.
create table private.editorial_articles (
  slug text primary key default 'article-' || gen_random_uuid()::text,
  revision integer not null default 1,
  draft jsonb not null,
  approved jsonb,
  edited_at timestamptz not null default clock_timestamp(),
  published_at timestamptz,
  updated_at timestamptz
);
create table private.editorial_images (
  id uuid primary key default gen_random_uuid(),
  webp bytea not null check (octet_length(webp) between 26 and 1048576),
  uploaded_at timestamptz not null default clock_timestamp()
);
alter table private.editorial_articles enable row level security;
alter table private.editorial_images enable row level security;
revoke all on private.editorial_articles, private.editorial_images from public,anon,authenticated,service_role;

create function private.check_editorial_copy(doc jsonb, publishing boolean)
returns void language plpgsql security invoker set search_path='' as $$
declare
  b jsonb;
  k text;
  content_found boolean := false;
  image_id text;
  sources text[] := '{}';
begin
  if jsonb_typeof(doc) is distinct from 'object' or not (doc ?& array['title','summary','cover','blocks'])
    or doc - array['title','summary','cover','blocks'] <> '{}'
    or jsonb_typeof(doc->'title') <> 'string' or length(doc->>'title') > 120 or (doc->>'title') !~ '[^[:space:]　]'
    or jsonb_typeof(doc->'summary') <> 'string' or length(doc->>'summary') > 300
    or (publishing and (doc->>'summary') !~ '[^[:space:]　]')
    or jsonb_typeof(doc->'cover') not in ('string','null')
    or jsonb_typeof(doc->'blocks') <> 'array' or jsonb_array_length(doc->'blocks') > 80 then
    raise exception 'タイトル、概要、サムネイル、ブロック数を確認してください。';
  end if;
  if doc->>'cover' is not null and not exists(select 1 from private.editorial_images where id=(doc->>'cover')::uuid and id::text=doc->>'cover') then
    raise exception 'サムネイル画像を確認してください。';
  end if;
  for b in select value from jsonb_array_elements(doc->'blocks') loop
    k:=b->>'type';
    if k in ('text','heading') then
      if b - array['type','text'] <> '{}' or jsonb_typeof(b->'text') is distinct from 'string'
        or length(b->>'text') > (case k when 'heading' then 140 else 6000 end)
        or (publishing and (b->>'text') !~ '[^[:space:]　]') then
        raise exception '見出しまたは本文の長さと未入力欄を確認してください。';
      end if;
    elsif k='image' then
      image_id:=nullif(b->>'id','');
      if b - array['type','id','alt'] <> '{}' or not (b ? 'id')
        or jsonb_typeof(b->'alt') is distinct from 'string' or length(b->>'alt')>180
        or (publishing and image_id is null)
        or (image_id is not null and not exists(select 1 from private.editorial_images where id=image_id::uuid and id::text=image_id)) then
        raise exception '本文画像と画像の説明を確認してください。';
      end if;
    elsif k='youtube' then
      if b - array['type','id'] <> '{}' or jsonb_typeof(b->'id') is distinct from 'string'
        or ((publishing or b->>'id'<>'') and (b->>'id') !~ '^[a-zA-Z0-9_-]{11}$') then
        raise exception 'YouTube動画の指定を確認してください。';
      end if;
    elsif k='stats' then
      if b - array['type','slug','kind'] <> '{}' or jsonb_typeof(b->'slug') is distinct from 'string'
        or coalesce(b->>'kind','') not in ('encounters','wins','tier')
        or ((publishing or b->>'slug'<>'') and (b->>'slug') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}-[0-9a-f-]{36}$') then
        raise exception '公開中の環境レポートから掲載する集計を選択してください。';
      end if;
      if b->>'slug'<>'' and not (b->>'slug'=any(sources)) then
        sources:=array_append(sources,b->>'slug');
        if cardinality(sources)>6 then raise exception '参照する環境レポートは6件までです。'; end if;
        if publishing and private.read_environment_reports(b->>'slug') is null then
          raise exception '参照する環境レポートは現在公開されていません。';
        end if;
      end if;
    else
      raise exception '使用できないブロックです。';
    end if;
    if k<>'heading' then content_found:=true; end if;
  end loop;
  if publishing and not content_found then raise exception '本文、画像、動画、集計のいずれかを追加してください。'; end if;
end $$;

create function private.manage_editorial_article(p_action text,p_slug text,p_revision integer,p_content jsonb,p_confirmed boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  item private.editorial_articles%rowtype;
  stamp timestamptz;
begin
  perform private.require_environment_review_admin();
  if p_action='list' then
    return (select coalesce(jsonb_agg(jsonb_build_object('slug',slug,'title',draft->>'title',
      'revision',revision,'active',approved is not null) order by edited_at desc,slug),'[]') from private.editorial_articles);
  end if;
  if p_action='read' then
    select * into strict item from private.editorial_articles where slug=p_slug;
  else
    -- Serialize infrequent admin writes with cleanup of old abandoned uploads.
    perform pg_advisory_xact_lock(hashtextextended('editorial_articles',0));
    stamp:=clock_timestamp();
    if p_action='save' and p_slug is null and p_revision is null then
      perform private.check_editorial_copy(p_content,false);
      insert into private.editorial_articles(draft) values(p_content) returning * into item;
    else
      select * into item from private.editorial_articles where slug=p_slug for update;
      if not found or item.revision is distinct from p_revision then
        raise exception '記事が変更されました。再読込してください。' using errcode='40001';
      end if;
      if p_action='save' then
        perform private.check_editorial_copy(p_content,false);
        update private.editorial_articles set draft=p_content,revision=revision+1,edited_at=stamp where slug=p_slug returning * into item;
      elsif p_action='publish' and p_confirmed is true and p_content is null and item.approved is distinct from item.draft then
        perform private.check_editorial_copy(item.draft,true);
        update private.editorial_articles set approved=draft,published_at=coalesce(published_at,stamp),
          updated_at=stamp,edited_at=stamp,revision=revision+1 where slug=p_slug returning * into item;
      elsif p_action='stop' and p_confirmed is true and p_content is null and item.approved is not null then
        update private.editorial_articles set approved=null,edited_at=stamp,revision=revision+1 where slug=p_slug returning * into item;
      else
        raise exception '操作内容、保存済みの変更、公開または停止の確認を見直してください。';
      end if;
    end if;
  end if;
  return jsonb_build_object('slug',item.slug,'revision',item.revision,'draft',item.draft,
    'active',item.approved is not null,'publishedAt',item.published_at);
end $$;

create function private.get_editorial_articles(p_slug text)
returns jsonb language sql stable security definer set search_path='' as $$
  select case when p_slug is null then
    (select coalesce(jsonb_agg(jsonb_build_object('slug',slug,'title',approved->>'title','summary',approved->>'summary',
      'cover',approved->'cover','publishedAt',published_at,'updatedAt',updated_at) order by published_at desc,slug),'[]')
     from private.editorial_articles where approved is not null)
  else (select approved || jsonb_build_object('slug',slug,'publishedAt',published_at,'updatedAt',updated_at)
    from private.editorial_articles where slug=p_slug and approved is not null) end
$$;

create function private.editorial_uses_image(doc jsonb,img uuid) returns boolean
language sql immutable strict security invoker set search_path='' as $$
  select doc->>'cover'=img::text or (doc->'blocks') @> jsonb_build_array(jsonb_build_object('type','image','id',img::text))
$$;

create function private.save_editorial_image(p_base64 text)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  contents bytea;
  saved_id uuid;
begin
  perform private.require_environment_review_admin();
  if p_base64 is null or octet_length(p_base64)>1398104 then raise exception '画像は1MiB以下にしてください。'; end if;
  contents:=decode(p_base64,'base64');
  if octet_length(contents) not between 26 and 1048576 or substr(contents,1,4)<>'RIFF'::bytea
     or substr(contents,9,4)<>'WEBP'::bytea or substr(contents,13,4) not in ('VP8 '::bytea,'VP8L'::bytea,'VP8X'::bytea)
     or (substr(contents,13,4)='VP8X'::bytea and (get_byte(contents,20) & 2)<>0)
     or (get_byte(contents,4)+256*get_byte(contents,5)+65536*get_byte(contents,6)+16777216::bigint*get_byte(contents,7))
        <> octet_length(contents)-8 then
    raise exception '1MiB以下の静止画WebPを指定してください。';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('editorial_articles',0));
  delete from private.editorial_images i where uploaded_at < now()-interval '30 days' and not exists(
    select 1 from private.editorial_articles a where private.editorial_uses_image(a.draft,i.id) or private.editorial_uses_image(a.approved,i.id));
  insert into private.editorial_images(webp) values(contents) returning id into saved_id;
  return saved_id;
end $$;

create function private.read_editorial_image(p_id uuid,p_preview boolean)
returns text language plpgsql stable security definer set search_path='' as $$
begin
  if p_preview is true then
    perform private.require_environment_review_admin();
  elsif not exists(select 1 from private.editorial_articles where private.editorial_uses_image(approved,p_id)) then
    return null;
  end if;
  return (select replace(encode(webp,'base64'),E'\n','') from private.editorial_images where id=p_id);
end $$;

create function public.manage_editorial_article(p_action text,p_slug text default null,p_revision integer default null,
  p_content jsonb default null,p_confirmed boolean default false) returns jsonb language sql security invoker set search_path=''
return private.manage_editorial_article(p_action,p_slug,p_revision,p_content,p_confirmed);
create function public.get_editorial_articles(p_slug text default null) returns jsonb language sql stable security invoker set search_path=''
return private.get_editorial_articles(p_slug);
create function public.save_editorial_image(p_base64 text) returns uuid language sql security invoker set search_path=''
return private.save_editorial_image(p_base64);
create function public.read_editorial_image(p_id uuid,p_preview boolean default false) returns text language sql stable security invoker set search_path=''
return private.read_editorial_image(p_id,p_preview);

revoke all on function private.check_editorial_copy(jsonb,boolean), private.editorial_uses_image(jsonb,uuid),
  private.manage_editorial_article(text,text,integer,jsonb,boolean),public.manage_editorial_article(text,text,integer,jsonb,boolean),
  private.get_editorial_articles(text),public.get_editorial_articles(text),
  private.save_editorial_image(text),public.save_editorial_image(text),
  private.read_editorial_image(uuid,boolean),public.read_editorial_image(uuid,boolean)
  from public,anon,authenticated,service_role;
grant execute on function private.manage_editorial_article(text,text,integer,jsonb,boolean),public.manage_editorial_article(text,text,integer,jsonb,boolean),
  private.save_editorial_image(text),public.save_editorial_image(text) to authenticated;
grant execute on function private.get_editorial_articles(text),public.get_editorial_articles(text),
  private.read_editorial_image(uuid,boolean),public.read_editorial_image(uuid,boolean) to anon,authenticated;
commit;

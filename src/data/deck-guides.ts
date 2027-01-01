import catalog from "@/data/card-index.json";
import type { GuideName } from "@/lib/deck-guide-paths";

export type DeckGuide = {
  summary: string;
  recipe: [cardId: number, copies: number][];
  source: string;
  date: string;
  checkedOn?: string;
  image: string;
  portal: string;
  author?: string;
  variant?: {
    author: string;
    source: string;
    date: string;
    portal: string;
    recipe: DeckGuide["recipe"];
  };
  historical: boolean;
  note: string | null;
  mulligan: [cardId: number, reason: string][];
  turns: [string, string, string];
  counters: string[];
  refs: [title: string, url: string][];
};

export const catalogById = new Map(catalog.cards.map(card => [card.id, card]));

// A recipe can rotate out after publication. Keep editorial notes and the
// original review date separate from the current Deck Portal eligibility.
export function isHistoricalGuide(guide: DeckGuide) {
  return guide.historical || !isRotationList(guide.recipe);
}

export function isRotationList(recipe: DeckGuide["recipe"]) {
  return recipe.every(([id]) => catalogById.get(id)?.rotation === true);
}

// Keep the original recipe, attribution and play notes together. Only the
// order shown to readers changes for the neutral Puppet archetype.
export function guideRecipeLists(name: GuideName) {
  const guide = guides[name];
  const variant = guide.variant && isRotationList(guide.variant.recipe) ? guide.variant : null;
  if (name === "N人形ネメシス" && variant && !isHistoricalGuide(guide)) {
    return { primary: variant, comparison: guide };
  }
  return { primary: guide, comparison: variant };
}

// The recipe date belongs to the cited article, not to SVML's rolling statistics.
// Keep the Portal link for the exact list even when the source publishes a new build.
export const checkedOn = "2026-12-25";
export const guides: Record<GuideName, DeckGuide> = {
  コンボエルフ: {
    summary: "操嵩のアナテマ・ダストデイズに進化を使い、コンボ3の達成と手札補充を繰り返します。強化した疾走フォロワーが決め手です。",
    recipe: [[10614120, 3], [10811130, 3], [10911110, 3], [11113310, 1], [10712110, 3], [10912110, 3], [10913110, 3], [11001110, 3], [10914110, 3], [11002110, 3], [10714110, 3], [10913310, 2], [11114120, 3], [10714120, 1], [10814110, 3]],
    source: "https://gamewith.jp/shadowverse-wb/559139",
    date: "2026-12-25",
    image: "https://img.gamewith.jp/img/180de0af446899f10b928172bb336436.png",
    portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.1.eVLe.eVLe.eVLe.etGk.etGk.etGk.etl-.etl-.etl-.etm8.fFRw.fFRw.fFRw.fGAU.fGAU.fGAU.fds6.fds6.fds6.fe5k.fe5k.fe5k.feLM.feLM.feLM.feOU.feOU.fea-.fea-.fea-.fzqM.fzqM.fzqM.f-3-.f-3-.f-3-.gPDU.gPQ8.gPQ8.gPQ8",
    historical: false,
    note: "別構築はエルフトラッパーを2枚採用。軽いカードを手元に増やす選択肢です。",
    mulligan: [
      [10714110,"進化でクレストを得るのが最優先です。1枚目は手元に残します。"],
      [10912110,"フェアリーを手札に加えられるため、次のコンボを組みやすくなります。"],
      [10911110,"序盤の突進としても、コンボ達成後の手札補充としても使えます。"],
    ],
    turns: [
      "根差の刺客で得たフェアリーをすぐに使うか考えます。相手の展開が遅ければ、次のコンボに使えるよう残します。",
      "ダストデイズで相手の体力を下げつつ進化します。コンボ3で枝葉の舎弟頭を使い、次のターンの軽い札を引き込みます。",
      "守護が並んでいれば煙管の咎人・マガチヨをコンボ3で使い、超進化で攻撃します。緑風のレイピア使いの2PPも計算に入れます。",
    ],
    counters: [
      "序盤から小型を並べて、相手がコンボ用の札を早いうちに処理に使うよう促します。",
      "マガチヨの全体4点を意識し、体力5以上の守護や回復で疾走の攻撃を受け止めます。",
    ],
    refs: [
      ["シャドラボ・第11弾の連勝デッキ投稿一覧","https://svlabo.jp/blog-entry-2082.html"],
    ],
    variant: {
      author: "007",
      source: "https://x.com/zrn0070723/status/2136283255414685739",
      recipe: [[10614120, 3], [10711120, 2], [10713310, 1], [10811130, 3], [10911110, 3], [10712110, 3], [10912110, 3], [10913110, 3], [11001110, 3], [10914110, 3], [10714110, 3], [10913310, 3], [11114120, 3], [10714120, 1], [10814110, 3]],
      portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.1.eVLe.eVLe.eVLe.et1G.et1G.fFRw.fFRw.fFRw.fds6.fds6.fds6.etZU.fzqM.fzqM.fzqM.etGk.etGk.etGk.fe5k.fe5k.fe5k.feLM.feLM.feLM.fea-.fea-.fea-.etl-.etl-.etl-.feOU.feOU.feOU.gPQ8.gPQ8.gPQ8.etm8.fGAU.fGAU.fGAU",
      date: "2026-12-25",
    },
  },
  テンポエルフ: {
    summary: "小型とスノーマンを並べ、処理には突進を使います。攻撃できる味方を残して獣言探偵・ノーシェの超進化で一気に削ります。",
    recipe: [[10711120, 3], [10811130, 3], [11012110, 3], [11112120, 3], [10814120, 3], [11012310, 3], [10914110, 3], [11013310, 3], [11113110, 3], [11013110, 2], [11114110, 3], [11114120, 2], [11014110, 3], [10814110, 3]],
    source: "https://gamewith.jp/shadowverse-wb/507802",
    date: "2026-12-25",
    image: "https://img.gamewith.jp/img/bfc7e5636d35acf7ceeb51398e457065.png",
    portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.1.et1G.et1G.et1G.fFRw.fFRw.fFRw.fGAU.fGAU.fGAU.fGAe.fGAe.fGAe.fea-.fea-.fea-.g0WE.g0WE.g0WE.g0ZM.g0ZM.g0ZM.g0ls.g0ls.g0o-.g0o-.g0o-.g0_U.g0_U.g0_U.gOwu.gOwu.gOwu.gPAM.gPAM.gPAM.gPP-.gPP-.gPP-.gPQ8.gPQ8",
    historical: false,
    note: "ゆきさんの初日投稿でも基本例と同じ40枚を確認。別構築は太古の妖精・ルフレを3枚採用しています。",
    mulligan: [
      [10711120,"重い札を戻してフェアリーを確保でき、1コストの枚数を増やせます。"],
      [11112120,"1PPで出すか、2PPでスノーマンと並べるかを選べます。"],
      [11113110,"相手の小型をスノーマンで処理しながらリリィを残せます。"],
    ],
    turns: [
      "元のコストが1のカードを2枚置いてから好奇のネズミを出します。相手の場が空なら、フェアリーを広げて次の攻撃に備えます。",
      "リリィがいる間にスノーマンを出せば突進で交換できます。レーネを使う時は本体と進化するスノーマンの枠を残します。",
      "相手の守護が残ったらノーシェの尋問で処理します。獣言探偵・ノーシェを超進化させる時は、先に攻撃せず全体強化を待ちます。",
    ],
    counters: [
      "元のコスト1のカードを場に2枚残させないことで、好奇のネズミの強化や疾走を抑えます。",
      "ノーシェの前は小型1体も打点になります。全体除去は相手が並べた直後に使いましょう。",
    ],
    refs: [
      ["シャドラボ・第11弾の連勝デッキ投稿一覧","https://svlabo.jp/blog-entry-2082.html"],
      ["ゆきさんのテンポエルフ（X）","https://x.com/yuki_kirai1/status/2136112568968323509"],
    ],
    variant: {
      author: "ねこす",
      source: "https://x.com/nekosu67/status/2136162956190867955",
      recipe: [[10711120, 3], [10811130, 3], [11012110, 3], [11112120, 3], [10812110, 3], [10814120, 3], [11012310, 3], [10811120, 1], [10914110, 3], [11013310, 3], [11113110, 3], [11114110, 3], [11014110, 3], [10814110, 3]],
      portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.1.et1G.et1G.et1G.fFRw.fFRw.fFRw.g0WE.g0WE.g0WE.gOwu.gOwu.gOwu.fFhE.fFhE.fFhE.fGAe.fGAe.fGAe.g0ZM.g0ZM.g0ZM.fFRm.fea-.fea-.fea-.gPAM.gPAM.gPAM.g0o-.g0o-.g0o-.gPP-.gPP-.gPP-.g0_U.g0_U.g0_U.fGAU.fGAU.fGAU",
      date: "2026-12-25",
    },
  },
  証拠ロイヤル: {
    summary: "証拠をアクトして手札の攻撃力と体力を入れ替えます。表裏探偵・ノー・ライフを出す直前に、疾走で攻めるかドレインで守るかを決めます。",
    recipe: [[10021110, 3], [11003210, 2], [11023310, 3], [10624120, 2], [10722110, 3], [11021110, 3], [11022110, 3], [10724110, 3], [10824110, 3], [11124110, 1], [10624110, 3], [11023110, 3], [10724120, 3], [10824120, 2], [11024110, 3]],
    source: "https://gamewith.jp/shadowverse-wb/585591",
    date: "2026-12-25",
    image: "https://img.gamewith.jp/img/5fc9e896c205a54c3d11a3e68db104a2.png",
    portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.2.cEZs.cEZs.cEZs.eXnk.eXnk.eXnk.eXnu.eXnu.evi-.evi-.evi-.ewCE.ewCE.ewCE.ewCO.ewCO.ewCO.fIck.fIck.fIck.fIcu.fIcu.f-LA.f-LA.g2is.g2is.g2is.g2yU.g2yU.g2yU.g3C6.g3C6.g3C6.g3FE.g3FE.g3FE.g3Rk.g3Rk.g3Rk.gRsE",
    historical: false,
    note: "基本例は証拠と連携を併用。別構築には響爪の分班長と終盤用のアルビオンバハムートが入っています。",
    mulligan: [
      [11023310,"最初の物証を用意できます。すでに証拠があるならアクト後の追加展開も狙えます。"],
      [11021110,"突進で相手を倒し、ラストワードで次の物証を残します。"],
      [10722110,"倒されてもナイトを残すので、相手の速い展開に対応できます。"],
    ],
    turns: [
      "無垢なる新聞売りで相手の場に触り、物証を確保します。証拠があればアクトしてからノー・ライフの問答を使い、追加の新聞売りを出します。",
      "安穏の好事家を出す前に手札の数値を確認します。本体に加えて同じ攻撃力と体力の新聞売りが2体出るので、3枠必要です。",
      "ノー・ライフの攻撃力が体力より高い時は疾走、低い時はドレインです。追加のアクトで必要な効果が消えないか、出す直前に確認します。",
    ],
    counters: [
      "新聞売りのラストワードを消滅で止め、次の物証を場に残させないようにします。",
      "安穏の好事家に備えて複数の敵を倒せる札を残し、ノー・ライフが出る前には守護を用意します。",
    ],
    refs: [
      ["シャドラボ・第11弾の連勝デッキ投稿一覧","https://svlabo.jp/blog-entry-2082.html"],
    ],
    variant: {
      author: "ドロベっち",
      source: "https://x.com/SKMT_UMR91/status/2136152221809266765",
      recipe: [[11003210, 2], [11023310, 3], [11101310, 2], [10624120, 1], [10722110, 3], [10823310, 1], [11021110, 3], [11022110, 3], [10724110, 3], [10723110, 3], [10824110, 3], [10624110, 3], [11023110, 3], [10724120, 3], [10804110, 1], [11024110, 3]],
      portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.2.gMH-.gMH-.f-LA.f-LA.g3FE.g3FE.g3FE.eXnu.evi-.evi-.evi-.g2is.g2is.g2is.fIQE.g2yU.g2yU.g2yU.ewCE.ewCE.ewCE.evyc.evyc.evyc.fIck.fIck.fIck.eXnk.eXnk.eXnk.g3C6.g3C6.g3C6.ewCO.ewCO.ewCO.fDkE.g3Rk.g3Rk.g3Rk",
      date: "2026-12-25",
    },
  },
  海賊ロイヤル: {
    summary: "戦慄の海賊旗を複数置き、軽いスペルで同時にカウントを進めます。逆行の咎人・バルバロスの疾走に旗の2点を重ねます。",
    recipe: [[10021110, 3], [11102310, 3], [10624120, 3], [10823310, 3], [10921110, 3], [11121110, 3], [10922110, 3], [10922310, 2], [11024120, 3], [10923310, 3], [10923110, 3], [11124110, 3], [10924110, 3], [10824120, 2]],
    source: "https://gamewith.jp/shadowverse-wb/573927",
    date: "2026-12-25",
    image: "https://img.gamewith.jp/img/62b6478a6aeb349fc090b1dd11c0cdeb.png",
    portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.2.cEZs.cEZs.cEZs.eXnu.eXnu.eXnu.fIQE.fIQE.fIQE.fIcu.fIcu.fgIM.fgIM.fgIM.fgX-.fgX-.fgX-.fgb6.fgb6.fgnc.fgnc.fgnc.fgqk.fgqk.fgqk.fh1E.fh1E.fh1E.g3Ru.g3Ru.g3Ru.gMXc.gMXc.gMXc.gR7M.gR7M.gR7M.gRsE.gRsE.gRsE",
    historical: false,
    note: "別構築は武具の鑑定と凄烈の天剣を各3枚採用。攻めに必要なカードを引きながら旗のカウントを進めます。",
    mulligan: [
      [10921110,"2PPで旗とフォロワーを同時に用意できます。"],
      [10922110,"突進で小型を倒し、後から旗を進める黄金の杯も確保できます。"],
      [11121110,"軽いスペルを2枚手に入れられるので、旗を出せる札と一緒に残します。"],
    ],
    turns: [
      "海域の斥候や渦潮の砲手で旗を置きます。相手の場が弱いなら、黄金の靴などは旗が複数並ぶまで取っておきます。",
      "波濤の副船長は進化でも旗を増やします。場を埋める前に残りカウントを見て、先に割る旗を決めます。",
      "バルバロスを出すと旗のカウントが5進みます。残り6なら軽いスペルをもう1枚用意し、疾走と同じターンに割ります。",
    ],
    counters: [
      "旗の残りカウントを数え、バルバロスで割れる枚数に応じて回復します。守護では旗のダメージを防げません。",
      "アージュドールは6PPで全体4点です。小型を全て並べず、除去後にも攻められる手札を残します。",
    ],
    refs: [
      ["シャドラボ・第11弾の連勝デッキ投稿一覧","https://svlabo.jp/blog-entry-2082.html"],
    ],
    variant: {
      author: "ホワイト",
      source: "https://x.com/snowwhite_9494/status/2136115351251476574",
      recipe: [[10021110, 3], [10623310, 3], [11102310, 3], [11121310, 3], [10624120, 3], [10823310, 2], [10921110, 3], [10922110, 3], [10922310, 2], [11024120, 3], [10923310, 3], [10923110, 3], [11124110, 3], [10924110, 3]],
      portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.2.gMXc.gMXc.gMXc.cEZs.cEZs.cEZs.eXbE.eXbE.eXbE.gRAU.gRAU.gRAU.eXnu.eXnu.eXnu.fgIM.fgIM.fgIM.fIQE.fIQE.fgX-.fgX-.fgX-.g3Ru.g3Ru.g3Ru.fgb6.fgb6.fgqk.fgqk.fgqk.fgnc.fgnc.fgnc.gRsE.gRsE.gRsE.fh1E.fh1E.fh1E",
      date: "2026-12-25",
    },
  },
  連携ロイヤル: {
    summary: "物証で手札を育てながらフォロワーを並べ、連携20を狙う混成型です。バニー＆バロンの追加ダメージとアルベールの疾走で詰めます。",
    recipe: [[10021110, 3], [10722310, 2], [11023310, 3], [10722110, 3], [11021110, 3], [10721120, 1], [11022110, 3], [10724110, 3], [10824110, 3], [11124110, 3], [10624110, 3], [11023110, 3], [10724120, 3], [10824120, 1], [11024110, 3]],
    source: "https://x.com/nika_wb/status/2136038317569487020",
    date: "2026-12-24",
    image: "https://pbs.twimg.com/media/HaS6sZwaAAAr9A-?format=jpg&name=small",
    portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.2.cEZs.cEZs.cEZs.evm6.evm6.g3FE.g3FE.g3FE.evi-.evi-.evi-.g2is.g2is.g2is.evTW.g2yU.g2yU.g2yU.ewCE.ewCE.ewCE.fIck.fIck.fIck.gRsE.gRsE.gRsE.eXnk.eXnk.eXnk.g3C6.g3C6.g3C6.ewCO.ewCO.ewCO.fIcu.g3Rk.g3Rk.g3Rk",
    author: "にか",
    historical: false,
    note: "にかさんの物証連携型です。物証を使わない純連携の実績とは区別してください。証拠ロイヤルの基本例よりアルベールを2枚多く採用しています。",
    mulligan: [
      [10722110,"ラストワードのナイトを含め、序盤から連携を2つ進められます。"],
      [11021110,"相手の小型と交換しながら物証を用意できます。"],
      [10721120,"ナイトを出し、手札にも次の展開用のスティールナイトを残せます。"],
    ],
    turns: [
      "聴略の諜報兵から調伝の連絡兵につなぎます。先に物証があるならアクト後にノー・ライフの問答を使うと、連携をさらに進められます。",
      "統音のアナテマ・ギルダリアを進化してスティールナイトを2体出します。盤面が埋まっている時は、先に攻撃できる味方を交換します。",
      "連携20まであと少しなら軽いフォロワーを先に出します。達成後の天命の弾丸・バニー＆バロンは登場時の4点で守護の上からも削れます。",
    ],
    counters: [
      "小型を倒しても連携は減りません。次にセザールで守護を付けられる味方を減らすことを目標にします。",
      "連携20に近づいたらバニー＆バロンの4点とアルベールの直接攻撃を見込み、体力に余裕を持たせます。",
    ],
    refs: [
      ["シャドラボ・第11弾の連勝デッキ投稿一覧","https://svlabo.jp/blog-entry-2082.html"],
    ],
  },
  エンハンスロイヤル: {
    summary: "旧き天剣・イドメタで信仰を起動し、エンハンスを使うたびに味方全体を強化。最後は霜天の迅雷・アルベールで守護を越えます。",
    recipe: [[10021110, 2], [10622310, 3], [10623310, 3], [11121310, 3], [11123310, 3], [11124120, 3], [10624120, 3], [10622110, 3], [11103110, 3], [11123110, 3], [10623110, 3], [11122120, 2], [11124110, 3], [10624110, 3]],
    source: "https://gamewith.jp/shadowverse-wb/546340",
    date: "2026-12-25",
    image: "https://img.gamewith.jp/img/797941afe8ecfe9d664d1c9c32243a8d.png",
    portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.2.cEZs.cEZs.eXIU.eXIU.eXIU.eXLc.eXLc.eXLc.eXY6.eXY6.eXY6.eXbE.eXbE.eXbE.eXnk.eXnk.eXnk.eXnu.eXnu.eXnu.gMk6.gMk6.gMk6.gRAU.gRAU.gRAU.gRN8.gRN8.gRcc.gRcc.gRcc.gRfk.gRfk.gRfk.gRsE.gRsE.gRsE.gRsO.gRsO.gRsO",
    historical: false,
    note: "別構築では寛厳の音帥・セザールとアルビオンバハムートを各1枚入れ、長期戦にも備えています。",
    mulligan: [
      [10624120,"最初の1枚で天剣の深淵を手に入れ、信仰値を稼ぎます。"],
      [10622310,"他に序盤の動きがあれば、3PPで使ってクレストを長持ちさせます。"],
      [11121310,"イドメタがない時に探しにいけます。2PPなら黄金の小剣も手に入ります。"],
    ],
    turns: [
      "2ターン目にイドメタを出し、相手が並べたら天剣の深淵で対応します。盤面に余裕があれば威風の行軍を3PPで使います。",
      "信仰値が5に届いたらイドメタを進化。先にフォロワーを並べ、最後にエンハンスを使うと新しく出した味方も強化できます。",
      "霜天の迅雷・アルベールは5PPから守護を無視できます。9PPで使うなら攻撃時の全体ダメージを先に当てて、残りの味方の攻撃先を決めます。",
    ],
    counters: [
      "小型を放置すると一度のエンハンスで全員の攻撃力が上がります。次に攻撃できる頭数を減らしましょう。",
      "守護だけで安全と考えず、アルベールが直接攻撃しても残る体力を確保します。",
    ],
    refs: [
      ["シャドラボ・第11弾の連勝デッキ投稿一覧","https://svlabo.jp/blog-entry-2082.html"],
    ],
    variant: {
      author: "クロノ",
      source: "https://x.com/kuronorakutsu_x/status/2136065203087532254",
      recipe: [[10622310, 3], [10623310, 3], [11121310, 3], [11123310, 3], [11124120, 2], [10624120, 3], [10622110, 3], [11103110, 3], [11123110, 3], [10623110, 3], [11122120, 3], [11124110, 3], [10624110, 3], [10724120, 1], [10804110, 1]],
      portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.2.gRsO.gRsO.eXLc.eXLc.eXLc.eXbE.eXbE.eXbE.gRAU.gRAU.gRAU.gRfk.gRfk.gRfk.eXnu.eXnu.eXnu.gMk6.gMk6.gMk6.eXIU.eXIU.eXIU.gRcc.gRcc.gRcc.eXY6.eXY6.eXY6.gRN8.gRN8.gRN8.gRsE.gRsE.gRsE.eXnk.eXnk.eXnk.ewCO.fDkE",
      date: "2026-12-24",
    },
  },
  実験体ウィッチ: {
    summary: "没入の実験体を場に出した累計を数え、6体目からの強化を狙います。万術の咎人・セフィーは手札にある間も融合で実験体を増やせます。",
    recipe: [[10031310, 3], [10131320, 3], [10931310, 2], [10803310, 3], [10931110, 3], [11103310, 2], [10833110, 3], [10833310, 3], [10932310, 3], [10932110, 3], [10933110, 3], [10933310, 3], [10834110, 3], [10934110, 3]],
    source: "https://gamewith.jp/shadowverse-wb/573926",
    date: "2026-12-25",
    image: "https://img.gamewith.jp/img/364c829d2452fdba14486b625379d2b9.png",
    portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.3.cH3E.cH3E.cH3E.cfTu.cfTu.cfTu.fDXk.fDXk.fDXk.fKpM.fKpM.fKpM.fKsU.fKsU.fKsU.fL2-.fL2-.fL2-.fikc.fikc.fikc.fink.fink.fi-E.fi-E.fi-E.fj1M.fj1M.fj1M.fjDs.fjDs.fjDs.fjG-.fjG-.fjG-.fjTU.fjTU.fjTU.gMnE.gMnE",
    historical: false,
    note: "GameWithのセフィーウィッチです。別構築ではアルビオンバハムートを3枚採用しています。",
    mulligan: [
      [10934110,"融合で余ったカードを実験体に替えられるため、1枚は確保したい札です。"],
      [10932310,"場と手札に実験体を1枚ずつ用意でき、次のターンも動けます。"],
      [10932110,"序盤に使う札がそろっていれば、4PPで実験体を2体増やせます。"],
    ],
    turns: [
      "セフィーの融合は2PPを使います。通常のプレイで手札を増やすか、余る2PPで実験体を出すかを先に決めます。",
      "心酔の研究者から出た実験体に必殺を付け、大型と交換します。すでに5体出していれば、新しい実験体は出た時点で強化されます。",
      "攻める時はセフィーと実験体2体のために場を3枠空け、超進化でクレストを得ます。守る時は8PPの心酔の研究者で守護を持つ実験体を3体出します。",
    ],
    counters: [
      "実験体を倒しても場に出た累計は減りません。強化前のターンに相手のリーダーへ圧力をかけます。",
      "烏ノ涅はランダムに大ダメージを2回与えます。大型だけを並べず、小型を添えて対象を分散します。",
    ],
    refs: [
      ["シャドラボ・第11弾の連勝デッキ投稿一覧","https://svlabo.jp/blog-entry-2082.html"],
    ],
    variant: {
      author: "あ",
      source: "https://x.com/satomi_NA_/status/2136261096919252999",
      recipe: [[10031310, 3], [10131320, 3], [10931310, 2], [10803310, 3], [10931110, 3], [10833110, 3], [10833310, 3], [10932310, 3], [10932110, 3], [10933110, 3], [10933310, 3], [10834110, 2], [10934110, 3], [10804110, 3]],
      portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.3.cH3E.cH3E.cH3E.cfTu.cfTu.cfTu.fink.fink.fDXk.fDXk.fDXk.fikc.fikc.fikc.fKpM.fKpM.fKpM.fKsU.fKsU.fKsU.fj1M.fj1M.fj1M.fi-E.fi-E.fi-E.fjDs.fjDs.fjDs.fjG-.fjG-.fjG-.fL2-.fL2-.fjTU.fjTU.fjTU.fDkE.fDkE.fDkE",
      date: "2026-12-25",
    },
  },
  秘術ウィッチ: {
    summary: "魔女の錬金釜で土の印を増やし、迷歌探偵・ノインハウエルの除去と組み合わせます。余った印はメルヴィで手札と体力に替えられます。",
    recipe: [[10031210, 3], [11032310, 2], [11133110, 3], [10731120, 3], [10732310, 2], [11031120, 3], [11033310, 3], [10732110, 2], [10733310, 3], [11032110, 3], [11034110, 3], [10733110, 1], [10734110, 3], [10834110, 1], [10734120, 3], [11034120, 2]],
    source: "https://gamewith.jp/shadowverse-wb/503024",
    date: "2026-12-25",
    image: "https://img.gamewith.jp/img/6da9d04c88b0a4fe1b2827dcf3c16b9d.png",
    portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.3.cH1g.cH1g.cH1g.exvm.exvm.exvm.ey9E.ey9E.eyCM.eyCM.eyOs.eyR-.eyR-.eyR-.eyeU.eyeU.eyeU.eyee.eyee.eyee.fL2-.g59G.g59G.g59G.g5Ok.g5Ok.g5Ok.g5Rs.g5Rs.g5hU.g5hU.g5hU.g5t-.g5t-.g5t-.g5u8.g5u8.gU2s.gU2s.gU2s",
    historical: false,
    note: "別構築ではスウィートエンティティを3枚採用し、地を這う雷撃も1枚加えています。",
    mulligan: [
      [10031210,"最初の土の印を置きながら次のカードを探せます。"],
      [11133110,"序盤は倒されても印を補充できます。重なった分は超進化用に残せます。"],
      [11034110,"錬金釜と一緒ならアクトで盤面を取り返しやすくなります。"],
    ],
    turns: [
      "魔女の錬金釜を早めに置き、残った1PPで印を増やします。メルヴィを交換に使い、次の秘術に必要な印を用意します。",
      "迷歌探偵・ノインハウエルを先に出してからアミュレットをアクトします。小型を先に倒すとランダムダメージの対象を絞れます。",
      "手札が尽きそうなら印を2つ残し、スターリープリンセス・メルヴィを超進化。盤面を取りたいならララアンセムに印を使います。",
    ],
    counters: [
      "ノインハウエルを処理せずにターンを返すと、次のアクトでも味方が削られます。場に残さないようにします。",
      "相手の印が少ない時は盤面を広げ、手札補充と除去に同時に印を使いにくい状況を作ります。",
    ],
    refs: [
      ["シャドラボ・第11弾の連勝デッキ投稿一覧","https://svlabo.jp/blog-entry-2082.html"],
    ],
    variant: {
      author: "Vqlknis",
      source: "https://x.com/Vqlknis/status/2136086925706723740",
      recipe: [[10031210, 3], [11032310, 2], [11133110, 3], [10731120, 3], [11031120, 3], [11033310, 3], [10732110, 3], [10733310, 3], [11032110, 3], [11034110, 3], [10733110, 3], [10832320, 1], [10734110, 3], [10734120, 2], [11034120, 2]],
      portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.3.gU2s.gU2s.gU2s.g5Rs.g5Rs.cH1g.cH1g.cH1g.exvm.exvm.exvm.g59G.g59G.g59G.g5hU.g5hU.g5hU.ey9E.ey9E.ey9E.g5Ok.g5Ok.g5Ok.g5t-.g5t-.g5t-.eyR-.eyR-.eyR-.eyOs.eyOs.eyOs.fKd0.eyeU.eyeU.eyeU.eyee.eyee.g5u8.g5u8",
      date: "2026-12-24",
    },
  },
  スペルウィッチ: {
    summary: "手札の極夜の軌跡・ドロシーを軽くし、手札を入れ替えた直後に再びスペルブーストを重ねて攻めます。",
    recipe: [[10031310, 3], [10831310, 3], [11102310, 2], [10832310, 3], [11103310, 2], [11132120, 3], [10833110, 3], [10833310, 3], [10832110, 3], [10834110, 3], [11134110, 2], [10834120, 2], [11131310, 2], [10934120, 3], [11134120, 3]],
    source: "https://gamewith.jp/shadowverse-wb/527318",
    date: "2026-12-25",
    image: "https://img.gamewith.jp/img/6116d52916441653d12196128aa43727.png",
    portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.3.cH3E.cH3E.cH3E.fKNE.fKNE.fKNE.fKZk.fKZk.fKZk.fKcs.fKcs.fKcs.fKpM.fKpM.fKpM.fKsU.fKsU.fKsU.fL2-.fL2-.fL2-.fL38.fL38.fjTe.fjTe.fjTe.gMXc.gMXc.gMnE.gMnE.gTck.gTck.gTpO.gTpO.gTpO.gUIU.gUIU.gUIe.gUIe.gUIe",
    historical: false,
    note: "「過剰反応」を2枚採用する作例も掲載。序盤に盤面を取り返す札の配分が異なります。",
    mulligan: [
      [11134120,"手札にある間にコストが下がるため、最初の1枚を確保します。"],
      [11132120,"カードを引きながらドロシーのコストも下げられます。"],
      [10833110,"除去に回せる魔弾を2枚得られるので、展開が速い相手に残します。"],
    ],
    turns: [
      "知恵の輝きで次の手を探し、凍空のマジックオウルで手札を増やします。ドロシーを引いた後は軽いスペルから使います。",
      "マナリアスクリプター・ティコの進化で魔弾を軽くし、小型を倒しながら手札を育てます。空きが少ない時は先にスペルを使います。",
      "ドロシーは残った手札もデッキへ戻します。今の恩愛の大地・テトラ＆ラティカで届くなら先に攻撃し、足りなければ新たな6枚に賭けます。",
    ],
    counters: [
      "相手が手札を整える間に複数のフォロワーを並べ、スペルを使う先を増やします。",
      "ドロシーで手札を入れ替えた直後も守護を残し、疾走を受けられるようにします。",
    ],
    refs: [
      ["シャドラボ・第11弾の連勝デッキ投稿一覧","https://svlabo.jp/blog-entry-2082.html"],
    ],
    variant: {
      author: "うおちゃ",
      source: "https://x.com/u0u0_cha/status/2136033317342609909",
      recipe: [[10031310, 2], [10131320, 3], [10931310, 2], [11102310, 3], [10832310, 2], [11132120, 3], [10833110, 3], [10833310, 3], [10832110, 3], [10834110, 3], [11134110, 2], [10834120, 2], [11131310, 3], [10934120, 3], [11134120, 3]],
      portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.3.gMXc.gMXc.gMXc.cH3E.cH3E.cfTu.cfTu.cfTu.fink.fink.gTpO.gTpO.gTpO.fKcs.fKcs.fKpM.fKpM.fKpM.fKsU.fKsU.fKsU.fKZk.fKZk.fKZk.fL2-.fL2-.fL2-.gUIU.gUIU.fL38.fL38.gTck.gTck.gTck.fjTe.fjTe.fjTe.gUIe.gUIe.gUIe",
      date: "2026-12-24",
    },
  },
  魔手ウィッチ: {
    summary: "天晶の魔手を出すたび、手札の旧き天晶・カルギデンスラが軽くなります。進化で手に入る天晶の深淵と疾走を組み合わせ、回復しながら勝負を決めます。",
    recipe: [[10503210, 3], [10631110, 3], [10031310, 3], [10831310, 3], [10632310, 3], [10803310, 3], [10631310, 3], [10634110, 3], [10833110, 3], [10833310, 3], [10633310, 3], [10832110, 1], [10834110, 1], [10534120, 2], [10634120, 3]],
    source: "https://gamewith.jp/shadowverse-wb/546341",
    date: "2026-12-21",
    image: "https://img.gamewith.jp/img/c7a542010320dfcf909a9d728aff29cd.png",
    portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.3.cH3E.cH3E.cH3E.e4Gg.e4Gg.e4Gg.eBpe.eBpe.eZV6.eZV6.eZV6.eZYE.eZYE.eZYE.eZns.eZns.eZns.ea1U.ea1U.ea1U.eaD-.eaD-.eaD-.eaE8.eaE8.eaE8.fDXk.fDXk.fDXk.fKNE.fKNE.fKNE.fKZk.fKpM.fKpM.fKpM.fKsU.fKsU.fKsU.fL2-",
    historical: true,
    note: "軸のシイムは使用できますが、大遊戯世界と明越花・アラは対象外です。第11弾の主要な40枚を確認できるまで、以下は前弾の参考例として掲載します。",
    mulligan: [
      [10634120,"10コストでも残します。手札に来る前に出した天晶の魔手の分は、コストが下がりません。"],
      [10503210,"早めに置いて1コストのカードを続け、2枚引いてカルギデンスラを探します。"],
      [10631310,"カルギデンスラがあれば優先。魔手が2体出るので、手札のカルギデンスラはそれぞれ2コスト下がります。"],
    ],
    turns: [
      "カルギデンスラが手札にまだなく、相手の攻めも緩いなら先にドロー。3PPあれば天晶授与で魔手を2体出し、1体を正常の侵食で破壊して2枚引けます。",
      "魔恋の慕情・シイムを出す前に場を3枠空けます。体力を戻したいときは、魔手の突進で全員を倒さず、シイムが進化してドレインで攻撃する相手を残します。",
      "カルギデンスラに進化を使い、天晶の深淵を確保。信仰値は強化・回復・ダメージにランダムで分かれるので、疾走で確実に与えられる分と分けて計算します。",
    ],
    counters: [
      "天晶の魔手は素の攻撃力が1で、場に出た直後に突進できます。小型同士で相打ちを狙うより、体力2以上のフォロワーを残すと魔手の消費を誘えます。",
      "カルギデンスラから出る魔手の疾走には守護が有効ですが、天晶の深淵の直接ダメージは防げません。進化を見たら体力を戻しつつ反撃の場を作ります。",
    ],
    refs: [
      ["Dexel｜林佳純さんの魔手ウィッチ解説（11月6日）","https://beyond-dexel.com/deck-witch-20261106/"],
    ],
  },
  ランプドラゴン: {
    summary: "竜の啓示で最大PPを伸ばし、フロストドラゴンで攻撃を止めてから大型の疾走で決めます。ほーちゃんを引けない時の進め方も押さえます。",
    recipe: [[10843310, 2], [10644120, 3], [10741110, 3], [10842120, 2], [10042310, 3], [11143310, 3], [11144120, 3], [10644110, 3], [10944120, 3], [11144110, 3], [10844120, 3], [10744110, 2], [10804110, 1], [11141110, 3], [11044110, 3]],
    source: "https://gamewith.jp/shadowverse-wb/503022",
    date: "2026-12-25",
    image: "https://img.gamewith.jp/img/4af42657a3fe2b4bf43de81dc2cc3968.png",
    portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.4.cJl6.cJl6.cJl6.ecgE.ecgE.ecgE.ecgO.ecgO.ecgO.e-Ls.e-Ls.e-Ls.e_4k.e_4k.fDkE.fN08.fN08.fNIk.fNIk.fNVO.fNVO.fNVO.flvu.flvu.flvu.g8KE.g8KE.g8KE.gV_s.gV_s.gV_s.gWYE.gWYE.gWYE.gWkk.gWkk.gWkk.gWku.gWku.gWku",
    historical: false,
    note: "GameWithのランプ型も伝説の鳳凰・ほーちゃんを3枚採用。こちらはフロストドラゴン入りで、別記事の大着地入りとは異なります。",
    mulligan: [
      [10042310,"最大PPを増やす基本札です。相手が速い時は軽い処理札も一緒に残します。"],
      [10741110,"突進で小型を処理できます。後から引けば4PPで複数の相手に対応できます。"],
      [11144120,"序盤にPPを伸ばした後、進化を使って盤面に干渉できます。"],
    ],
    turns: [
      "相手の場が空なら竜の啓示を優先します。すでに複数並んでいる時は喧伝の龍人で攻撃を受ける回数を減らします。",
      "手札に大型が集まったら絆の贈り物で直近に使う札を軽くします。ほーちゃんの軽減対象はデッキ内だけです。",
      "劣勢ならフロストドラゴンで相手を処理しながら2枚引きます。守護をどかせたら天喰の三悪・ライトオフの疾走で詰めます。",
    ],
    counters: [
      "竜の啓示を使うターンは盤面が薄くなります。早くから攻撃できる味方を残して、PPを増やす余裕を奪います。",
      "フロストドラゴンは2体に大ダメージを与えます。大型2体に戦力を集中させず、手札にも次の攻めを残します。",
    ],
    refs: [
      ["GameWith・ローテーションのデッキ一覧","https://gamewith.jp/shadowverse-wb/497197"],
      ["がわこさんの大着地入り（X）","https://x.com/phone84441465/status/2136111917190283561"],
    ],
  },
  ほーちゃんドラゴン: {
    summary: "絆の贈り物で伝説の鳳凰・ほーちゃんを5コストに下げ、盤面を一掃します。その後に引く大着地や大型の疾走を組み合わせて決めます。",
    recipe: [[10843310, 3], [10644120, 3], [10741110, 2], [10842120, 3], [10042310, 3], [11143310, 3], [11144120, 3], [10644110, 2], [10944120, 3], [11144110, 3], [10844120, 3], [10744110, 3], [11044110, 3], [11142310, 3]],
    source: "https://x.com/phone84441465/status/2136111917190283561",
    date: "2026-12-24",
    image: "https://pbs.twimg.com/media/HaT-d0ib0AAKfS8?format=jpg&name=small",
    portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.4.fNIk.fNIk.fNIk.ecgO.ecgO.ecgO.e-Ls.e-Ls.fN08.fN08.fN08.cJl6.cJl6.cJl6.gWYE.gWYE.gWYE.gWku.gWku.gWku.ecgE.ecgE.flvu.flvu.flvu.gWkk.gWkk.gWkk.fNVO.fNVO.fNVO.e_4k.e_4k.e_4k.g8KE.g8KE.g8KE.gWIc.gWIc.gWIc",
    author: "がわこ",
    historical: false,
    note: "がわこさんの大着地3枚型です。別構築のゆぴぃ。さんは喧伝の龍人を抜き、暗黒次元を2枚採用しています。",
    mulligan: [
      [11144110,"絆の贈り物の対象にするため、最初の1枚は手元に確保します。"],
      [11143310,"ほーちゃんと組み合わせると5PPで相手の場全体に5点を与えられます。"],
      [10842120,"必要な札を探しながら回復し、序盤の体力を維持できます。"],
    ],
    turns: [
      "キミカで余分な大型を捨てて手札を整えます。旧き天刀・ヴォーラライを捨てれば必殺を持つ味方も場に出ます。",
      "絆の贈り物をほーちゃんに使います。7PPのまま出してもデッキの軽減は働きますが、全体5点にはコスト5以下が必要です。",
      "ほーちゃんを出した後に引いた大着地なら5PPで使えます。手札に先に来ていた大着地は軽くならないので、実際のコストを確認します。",
    ],
    counters: [
      "絆の贈り物を見たら次の5PPを警戒します。体力5以下を並べ切らず、除去された後に出す札を確保します。",
      "ほーちゃん本体を倒してもデッキ内の軽減は残ります。大着地で盤面とリーダーに同時に入る5点に備えて回復します。",
    ],
    refs: [
      ["シャドラボ・第11弾の連勝デッキ投稿一覧","https://svlabo.jp/blog-entry-2082.html"],
    ],
    variant: {
      author: "ゆぴぃ。",
      source: "https://x.com/neko_yupi/status/2136147519730266370",
      recipe: [[10843310, 3], [10644120, 2], [10842120, 3], [10042310, 3], [11143310, 3], [10603210, 2], [11144120, 3], [10644110, 3], [10944120, 3], [11144110, 3], [10844120, 3], [10744110, 3], [11044110, 3], [11142310, 3]],
      portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.4.fNIk.fNIk.fNIk.ecgO.ecgO.fN08.fN08.fN08.cJl6.cJl6.cJl6.gWYE.gWYE.gWYE.eShA.eShA.gWku.gWku.gWku.ecgE.ecgE.ecgE.flvu.flvu.flvu.gWkk.gWkk.gWkk.fNVO.fNVO.fNVO.e_4k.e_4k.e_4k.g8KE.g8KE.g8KE.gWIc.gWIc.gWIc",
      date: "2026-12-25",
    },
  },
  フェイスドラゴン: {
    summary: "毎ターン少なくとも1体でリーダーを攻撃し、次のターンの疾走や除去を有効にします。アンテマリアは守護を越える最後の一押しです。",
    recipe: [[10941110, 3], [10941310, 3], [10644120, 3], [10842120, 2], [10942110, 3], [10943310, 3], [11103310, 1], [10641110, 3], [11042120, 3], [10641310, 2], [10741120, 2], [10943110, 3], [11044120, 3], [10644110, 3], [10944110, 3]],
    source: "https://gamewith.jp/shadowverse-wb/503021",
    date: "2026-12-25",
    image: "https://img.gamewith.jp/img/fbfebae8b3ad52dd1db0996fcb37ad9c.png",
    portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.4.ebxM.ebxM.ebxM.eb-U.eb-U.ecgE.ecgE.ecgE.ecgO.ecgO.ecgO.e-M0.e-M0.fN08.fN08.flAs.flAs.flAs.flD-.flD-.flD-.flQU.flQU.flQU.flg6.flg6.flg6.fljE.fljE.fljE.flvk.flvk.flvk.g7r8.g7r8.g7r8.g8KO.g8KO.g8KO.gMnE",
    historical: false,
    note: "別構築は天喰の暴行者を3枚採用。掲載例はキャリーワイバーンで味方を強化する形です。",
    mulligan: [
      [10941310,"最初のターンから盤面にフォロワーを置ける札です。"],
      [10941110,"先に攻撃できる札と一緒なら、次のターンの疾走で攻めを継続できます。"],
      [11042120,"潜伏で攻撃の足場を残し、味方を進化させられます。"],
    ],
    turns: [
      "直前の自分のターンにリーダーを攻撃していれば、ウンギアで6点を割り振れます。小型の処理を任せて攻撃をつなぎます。",
      "偵察のドラゴニュートが攻撃する前に、進化させたい味方を出します。対象が複数なら先に不要な味方を交換します。",
      "相手の体力が減っていればギルヴァの除去量も増えます。アンテマリアを使う前のターンは、リーダーへの攻撃を忘れないようにします。",
    ],
    counters: [
      "低コストの攻撃役も残さず倒します。リーダーへの攻撃が一度途切れると、次の疾走や除去を弱められます。",
      "アンテマリアは守護を無視できます。攻撃条件を満たされたら、守護を重ねるより先に体力を戻します。",
    ],
    refs: [
      ["シャドラボ・第11弾の連勝デッキ投稿一覧","https://svlabo.jp/blog-entry-2082.html"],
    ],
    variant: {
      author: "しろくまくん",
      source: "https://x.com/sirokumakundao/status/2136069454568309104",
      recipe: [[10941110, 3], [10941310, 3], [11041110, 3], [10644120, 3], [10842120, 2], [10942110, 3], [10943310, 3], [10641110, 3], [11042120, 3], [10641310, 2], [10741120, 1], [10943110, 3], [11044120, 3], [10644110, 2], [10944110, 3]],
      portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.4.flAs.flAs.flAs.g7bM.g7bM.g7bM.flD-.flD-.flD-.ecgO.ecgO.ecgO.fN08.fN08.flQU.flQU.flQU.fljE.fljE.fljE.ebxM.ebxM.ebxM.g7r8.g7r8.g7r8.e-M0.eb-U.eb-U.flg6.flg6.flg6.g8KO.g8KO.g8KO.ecgE.ecgE.flvk.flvk.flvk",
      date: "2026-12-24",
    },
  },
  ミッドレンジナイトメア: {
    summary: "小型を交換しながら墓場と手札を整え、淵底の大佐で反撃を受け止めます。終盤はデッドプレゼンター・マクミランのために墓場を残します。",
    recipe: [[10052110, 2], [10751120, 3], [10951120, 3], [11054120, 3], [11154120, 3], [10753310, 3], [11002110, 2], [10752110, 3], [10754110, 3], [10952110, 3], [11054110, 1], [10954110, 3], [10854110, 1], [10954120, 3], [10654110, 1], [10754120, 3]],
    source: "https://gamewith.jp/shadowverse-wb/503027",
    date: "2026-12-25",
    image: "https://img.gamewith.jp/img/fe3eaa7bb8e099178edc67cefbdf7212.png",
    portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.5.cM8E.cM8E.ef6U.f0oG.f0oG.f0oG.f11k.f11k.f11k.f1KU.f1KU.f1KU.f1W-.f1W-.f1W-.f1X8.f1X8.f1X8.fPxU.fndG.fndG.fndG.fnsk.fnsk.fnsk.foL-.foL-.foL-.foM8.foM8.foM8.f-3-.f-3-.gAmU.gAme.gAme.gAme.gZB8.gZB8.gZB8",
    historical: false,
    note: "別構築は月夜の吸血姫・ヴァンピィを2枚採用し、中盤から相手の体力を削ります。",
    mulligan: [
      [10751120,"倒されてもスケルトンが残るので、序盤の交換を有利に進められます。"],
      [11054120,"守護で攻撃を受けます。墓場があれば破壊後の手札補充にもつながります。"],
      [11154120,"2PPから盤面を作れます。体力に余裕のある序盤に使いたい札です。"],
    ],
    turns: [
      "デーモンドラム・ラズを先に置き、スケルトンを含めて相手の小型と交換します。墓場が少ない時はグレモリーを後に回します。",
      "小型が複数残ったらタイトロープキャットの進化で処理。大型が相手なら淵底の大佐を置き、守護を突破するための手数を増やします。",
      "マクミランを使う直前に墓場10と場の空き4枠を確認。足りない分は先に盤面のフォロワーを相打ちにして補います。",
    ],
    counters: [
      "ラストワードで味方を残す札には消滅が有効です。進化していないラズから処理するのも手です。",
      "淵底の大佐の破壊先はランダムです。大切なフォロワーだけを場に残した状態で倒すのは避けます。",
    ],
    refs: [
      ["シャドラボ・第11弾の連勝デッキ投稿一覧","https://svlabo.jp/blog-entry-2082.html"],
    ],
    variant: {
      author: "レナス",
      source: "https://x.com/renasuniconico/status/2136048918366757305",
      recipe: [[10851120, 3], [10951120, 3], [11054120, 3], [11154120, 3], [10753310, 3], [11103110, 1], [10752110, 3], [11154110, 2], [10754110, 3], [10952110, 3], [11054110, 2], [10954110, 3], [10854110, 1], [10954120, 3], [10654110, 1], [10754120, 3]],
      portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.5.fPCm.fPCm.fPCm.fndG.fndG.fndG.gAme.gAme.gAme.gZB8.gZB8.gZB8.gMk6.f1KU.f1KU.f1KU.f11k.f11k.f11k.gZA-.gZA-.f1W-.f1W-.f1W-.fnsk.fnsk.fnsk.gAmU.gAmU.foL-.foL-.foL-.fPxU.foM8.foM8.foM8.ef6U.f1X8.f1X8.f1X8",
      date: "2026-12-24",
    },
  },
  アグロナイトメア: {
    summary: "自分の体力を削りながら盤面を広げ、月夜の吸血姫・ヴァンピィで守護の向こうにいるリーダーを狙います。",
    recipe: [[10052110, 3], [10851120, 3], [10051130, 3], [10851130, 3], [10951110, 3], [11153310, 3], [11154120, 3], [10753310, 3], [10851110, 2], [10853110, 2], [11051120, 1], [11153110, 2], [11154110, 3], [10953110, 3], [10954120, 3]],
    source: "https://gamewith.jp/shadowverse-wb/503018",
    date: "2026-12-25",
    image: "https://img.gamewith.jp/img/363c9f7d96d9b4447aa7d62325f68e4e.png",
    portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.5.cLuw.cLuw.cLuw.cM8E.cM8E.cM8E.f1KU.f1KU.f1KU.fPCc.fPCc.fPCm.fPCm.fPCm.fPCw.fPCw.fPCw.fPhs.fPhs.fnd6.fnd6.fnd6.fo6M.fo6M.fo6M.foM8.foM8.foM8.gA1m.gYxM.gYxM.gY-U.gY-U.gY-U.gZA-.gZA-.gZA-.gZB8.gZB8.gZB8",
    historical: false,
    note: "別構築では鉄鎖の繋がりを2枚採用し、傍死のアナテマ・徒姫も2枚加えています。",
    mulligan: [
      [10851120,"攻撃時に両リーダーを削れます。次のターンの番犬の雪遊びと好相性です。"],
      [11153310,"先に自分がダメージを受けられる手札なら、強い盤面を作れます。"],
      [11154120,"自分の体力を調整しながら、後の攻めに使うココを確保できます。"],
    ],
    turns: [
      "キュートな悪魔・リリムが攻撃できるなら、先に攻撃してから番犬の雪遊びを使います。これでワイルドスノーマンが出ます。",
      "月夜の吸血姫・ヴァンピィに進化を使う前に、相手の残り体力と自分が受ける分を両方数えます。",
      "墓場が4以上なら悪辣のレッサーマミーを疾走に。ガロダートVSゼットの攻撃モードは自分も2点受けるので、倒し切れる時に選びます。",
    ],
    counters: [
      "キュートな悪魔・リリムを攻撃前に倒すと、相手は番犬の雪遊びの条件を別のカードで満たす必要があります。",
      "守護を置くだけではヴァンピィのダメージは防げません。体力が低い時は回復を先に使いましょう。",
    ],
    refs: [
      ["シャドラボ・第11弾の連勝デッキ投稿一覧","https://svlabo.jp/blog-entry-2082.html"],
    ],
    variant: {
      author: "ぱて",
      source: "https://x.com/ikayaki_su/status/2136119682239455573",
      recipe: [[10052110, 2], [10851120, 3], [11151310, 2], [10651110, 2], [10951110, 3], [10952310, 2], [11152110, 3], [11153310, 3], [11154120, 3], [10753310, 3], [11153110, 3], [11154110, 3], [10754110, 2], [10953110, 3], [10954120, 3]],
      portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.5.cM8E.cM8E.fPCm.fPCm.fPCm.gYVE.gYVE.eeNc.eeNc.fnd6.fnd6.fnd6.gYhk.gYhk.gYhk.gZB8.gZB8.gZB8.fnvs.fnvs.gY-U.gY-U.gY-U.f1KU.f1KU.f1KU.gYxM.gYxM.gYxM.gZA-.gZA-.gZA-.f1W-.f1W-.fo6M.fo6M.fo6M.foM8.foM8.foM8",
      date: "2026-12-25",
    },
  },
  リアニメイトナイトメア: {
    summary: "雪玉の悪童を突進で相打ちさせ、ラストワードで相手のリーダーに5点。怪物の復活で再び場に出し、守護を攻撃しながら相手の体力を削ります。",
    recipe: [[10851120, 3], [11151310, 2], [10651110, 3], [11054120, 3], [11154120, 3], [10953310, 3], [11153310, 2], [10753310, 3], [11152310, 3], [11153110, 3], [11154110, 3], [10754110, 3], [11151110, 3], [10954120, 3]],
    source: "https://gamewith.jp/shadowverse-wb/597099",
    date: "2026-12-28",
    checkedOn: "2026-12-28",
    image: "https://img.gamewith.jp/img/040248e10932a3c7f30ecebde32315ca.png",
    portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.5.eeNc.eeNc.eeNc.f1KU.f1KU.f1KU.f1W-.f1W-.f1W-.fPCm.fPCm.fPCm.fo9U.fo9U.fo9U.foM8.foM8.foM8.gAme.gAme.gAme.gYS6.gYS6.gYS6.gYVE.gYVE.gYks.gYks.gYks.gYxM.gYxM.gYxM.gY-U.gY-U.gZA-.gZA-.gZA-.gZB8.gZB8.gZB8",
    historical: false,
    note: "GameWithで「自傷ナイトメア」として掲載されている構築です。SV Match Logでは雪玉の悪童を怪物の復活で繰り返し使う型を「リアニメイトナイトメア」に分類しています。",
    mulligan: [
      [10851120,"1ターン目から出せます。次のターンに攻撃できれば、番犬の雪遊びの条件も満たせます。"],
      [10651110,"相手の小型と相打ちしながら、ラストワードで次の札を引けます。"],
      [11054120,"速い相手には守護で攻撃を受け、先に出したリリムを守ります。"],
      [11154120,"2ターン目に出して番犬の左腕・ココを確保し、次の攻めにつなげます。"],
      [11154110,"1～2コストのフォロワーも一緒に引けた時に残します。序盤に動けない手札なら交換します。"],
    ],
    turns: [
      "キュートな悪魔・リリムの攻撃で自分もダメージを受けてから番犬の雪遊びを使い、ワイルドスノーマンを出します。相手の体力を10まで削れれば、悪童のラストワード2回で決着を狙えます。",
      "月夜の吸血姫・ヴァンピィでクレストを得たら、自分のターンに受けるダメージで突進を持つバットを出せます。相手の小型はバットで処理し、雪玉の悪童が相打ちできる攻撃力2以上の相手を残します。",
      "雪玉の悪童が一度破壊されたら、自分の体力が4以上ある時に怪物の復活で呼び戻します。攻撃前に死神払いを使い、悪童と出し直した悪童がそれぞれ突進で破壊されれば、計5PPで相手のリーダーに10点です。",
    ],
    counters: [
      "最初の雪玉の悪童が場に残ったら、消滅や変身で対処します。破壊を避けると、ラストワードの5点と怪物の復活による再登場をまとめて防げます。",
      "怪物の復活は使う側も3点受けます。守護で攻撃を受け止めるだけでなく、相手の体力を3以下まで削って復活を使いにくくしましょう。",
    ],
    refs: [
      ["GameWith・雪玉の悪童の能力","https://gamewith.jp/shadowverse-wb/596640"],
      ["GameWith・怪物の復活の能力","https://gamewith.jp/shadowverse-wb/596665"],
      ["GameWith・死神払いの能力","https://gamewith.jp/shadowverse-wb/573418"],
    ],
  },
  シャクドウナイトメア: {
    summary: "3コストを18枚、6コストを11枚に寄せた構築です。手札を多く保ち、奥夜花・シャクドウの引き直しで同じコストを4枚以上揃えて大ダメージを狙います。",
    recipe: [[10751110, 3], [11054120, 2], [10553310, 3], [10702110, 2], [10703110, 2], [11002110, 3], [10552110, 3], [10651120, 2], [10653310, 3], [10753310, 3], [10901110, 2], [10754110, 3], [10952110, 3], [11054110, 3], [10554120, 3]],
    source: "https://gamewith.jp/shadowverse-wb/537775",
    date: "2026-12-21",
    image: "https://img.gamewith.jp/img/72cb1e8e9dfec5cca0d93b52c7650fc9.png",
    portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.5.eGCk.eGCk.eGCk.eGVU.eGVU.eGVU.eGi8.eGi8.eGi8.eeNm.eeNm.eev-.eev-.eev-.eqqU.eqqU.er46.er46.f0o6.f0o6.f0o6.f1KU.f1KU.f1KU.f1W-.f1W-.f1W-.fbPs.fbPs.fnsk.fnsk.fnsk.f-3-.f-3-.f-3-.gAmU.gAmU.gAmU.gAme.gAme",
    historical: true,
    note: "奥夜花・シャクドウが対象外になったため、以下は第10弾当時の構築と立ち回りです。",
    mulligan: [
      [10751110,"相手が早く攻めてくるなら優先します。突進で相打ちを取り、ラストワードのバットで手札の枚数も保てます。"],
      [10553310,"相手の出足が遅ければ優先。手札を補充しつつ、同じコストが4枚揃ったときの守護で時間を稼ぎます。"],
      [11002110,"2ターン目に動けるなら残します。相手の体力2までのフォロワーを倒しながら、神域の物証を手札に確保できます。"],
    ],
    turns: [
      "相手の場に小型が並ぶなら、枯渇の天眼の全体2ダメージでまとめて処理します。享楽の上位市民も同じ範囲を処理できますが、手札を1枚捨てる点に注意します。",
      "傍死のアナテマ・徒姫でデッキからヴァンプキーボード・ルルミとドゥームズチェンジ・グレモリーを呼び、残りの3・6コストの比率を高めます。超進化権は最後に1回残します。",
      "9PPで奥夜花・シャクドウを出した後、引き直せる手札が最低4枚必要です。超進化を含む4回の判定すべてに成功しても16点なので、相手の体力を先に削っておきます。",
    ],
    counters: [
      "相手が9PPに届く前に、能力だけで最大16点、超進化したフォロワーの攻撃で味方が倒されるとさらに1点と見積もります。相手の場に残ったフォロワーの攻撃も加え、必要な回復量を決めます。",
      "全体2ダメージだけで一掃されないよう、体力3以上のフォロワーを混ぜて攻めます。守護を並べても能力ダメージは防げないので、相手に手札や超進化権を使わせましょう。",
    ],
    refs: [
      ["えびふらい定食｜3コスト軸の手札管理（別構築）","https://note.com/ultra39/n/n80a13666d7c2"],
      ["にゃんたん｜第10弾の超進化と手札管理（2・6コスト型）","https://www.nyantan-kkkmhf.com/?p=4064"],
      ["GameWith｜第11弾のローテーション変更","https://gamewith.jp/shadowverse-wb/573327"],
    ],
  },
  ミルティオナイトメア: {
    summary: "ゴーストを手札に集めて攻めるデッキです。ミルティオの超進化でクレストを得ると、手札から出すゴーストが1PPで3点の疾走に変わります。",
    recipe: [[10503210, 3], [10052110, 3], [10851120, 3], [11051310, 3], [10803310, 3], [10751110, 3], [11051110, 2], [11054120, 3], [10552310, 3], [10651120, 3], [10753310, 3], [10851110, 2], [10853110, 3], [10554110, 3]],
    source: "https://gamewith.jp/shadowverse-wb/537722",
    date: "2026-12-21",
    image: "https://img.gamewith.jp/img/cf41efb60c59c928104f203db074a2a6.png",
    portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.5.cM8E.cM8E.cM8E.e4Gg.e4Gg.e4Gg.eGFs.eGFs.eGFs.eGh-.eGh-.eGh-.eeNm.eeNm.eeNm.f0o6.f0o6.f0o6.f1KU.f1KU.f1KU.fDXk.fDXk.fDXk.fPCc.fPCc.fPCm.fPCm.fPCm.fPhs.fPhs.fPhs.gA1c.gA1c.gA4k.gA4k.gA4k.gAme.gAme.gAme",
    historical: true,
    note: "充つ《恋人と節制》・ミルティオ＆ルーゼンが対象外になったため、以下は第10弾当時の構築と立ち回りです。",
    mulligan: [
      [10851120,"先攻・後攻とも優先。序盤に攻撃し、破壊された後のバットは終盤のドレイン用に残せます。"],
      [10751110,"後攻で相手の先手を取り返したいときに。体力2までの相手を倒し、場に残った味方の攻撃をリーダーに回せます。"],
      [10503210,"ほかに1コストが2枚あれば残します。場に置いた後、1コストを続けてプレイすればカウントが進み、手札補充を早められます。"],
    ],
    turns: [
      "リリムで先に体力を削り、相手のフォロワーはゴーストエスケーパーの突進で処理します。手札に加わったゴーストは、今の1点とクレスト取得後の3点を比べて使います。",
      "誠実なる呪い屋・スージーを進化させて、手札のゴーストの攻撃力を3上げます。ミルティオのクレスト取得後はスージーのファンファーレが働かないので、除去も先に済ませます。",
      "7PPで充つ《恋人と節制》・ミルティオ＆ルーゼンを超進化させます。次のターン、強化済みと通常のゴーストを1枚ずつ出せば、守護がない相手に合計9点。先に倒せるときは7PPを疾走に回します。",
    ],
    counters: [
      "ゴーストを止める守護はミルティオの進化後に出します。先に複数並べても、進化によるランダム破壊に巻き込まれ、次のターンの攻撃を防げなくなります。",
      "守護を無視する透き通る信念・アンサージュも入っています。相手がスージーを進化させた後は、強化された疾走を想定して体力も回復しましょう。",
    ],
    refs: [
      ["にゃんたん｜ゴーストの打点計算（別構築）","https://www.nyantan-kkkmhf.com/?p=3614"],
      ["シャドウバース連勝まとめ｜ねむるさんの初手の選び方（調整前）","https://shadowverse-wins.com/single.php?manageId=109652"],
      ["GameWith｜第11弾のローテーション変更","https://gamewith.jp/shadowverse-wb/573327"],
    ],
  },
  兎ビショップ: {
    summary: "地害の兎が場に出た時に失う手札を調整し、ラストワードの2点を積み重ねます。白雪の翼・アイテールで終盤の展開役も探せます。",
    recipe: [[10062210, 3], [10861110, 3], [11001110, 3], [11061110, 1], [10863110, 3], [10962120, 3], [11002110, 1], [11062110, 3], [11063310, 3], [11164120, 1], [10061210, 2], [10864120, 3], [11062310, 3], [11064110, 3], [10861120, 2], [11063110, 3]],
    source: "https://gamewith.jp/shadowverse-wb/585590",
    date: "2026-12-25",
    image: "https://img.gamewith.jp/img/2210f136ebf158370a1fb2e642904f59.png",
    portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.6.cOMQ.cOMQ.cOc2.cOc2.cOc2.fRes.fRes.fRes.fRf0.fRf0.fS86.fS86.fS86.fSNu.fSNu.fSNu.fqJ8.fqJ8.fqJ8.fzqM.fzqM.fzqM.f-3-.gCTs.gCjU.gCjU.gCjU.gCmc.gCmc.gCmc.gCz6.gCz6.gCz6.gD0E.gD0E.gD0E.gDCk.gDCk.gDCk.gbdO",
    historical: false,
    note: "基本例の白雪の翼・アイテールは1枚。別構築では3枚に増やして後続を探しやすくしています。",
    mulligan: [
      [10062210,"先に置けば、後から出るホーリーファルコンと一緒に攻められます。"],
      [11062110,"地害の兎を手札に加え、出すタイミングを自分で選べます。"],
      [11063310,"相手の展開次第で除去と兎の展開を選び分けられます。"],
    ],
    turns: [
      "手札で一番軽い札を確認します。地害の兎を出す直前に軽い札を全て使うと、次に必要なカードを失うことがあります。",
      "地害の三悪・ラピッドハットで相手の大きな守護を消滅させ、進化でクレストを取ります。兎を交換する前に攻撃先を決めます。",
      "荒廃の繁殖を8PPで使うなら場を4枠空けます。相手の場を消滅させたい時は地害の矯正者に切り替えます。",
    ],
    counters: [
      "地害の兎を破壊するとリーダーに2点入ります。体力が低い時は消滅や変身を使います。",
      "ラピッドハットが出る直前は守護1体に頼らず、後続を出せる手札や回復を確保します。",
    ],
    refs: [
      ["シャドラボ・第11弾の連勝デッキ投稿一覧","https://svlabo.jp/blog-entry-2082.html"],
    ],
    variant: {
      author: "ぎわぎわ",
      source: "https://x.com/_giwagiwa/status/2136158776667578605",
      recipe: [[10062210, 3], [10861110, 3], [11001110, 2], [11061110, 2], [10863110, 3], [10962120, 3], [11002110, 2], [11062110, 1], [11063310, 3], [11164120, 3], [10061210, 3], [10864120, 3], [11062310, 3], [11064110, 3], [10861120, 1], [11063110, 2]],
      portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.6.cOc2.cOc2.cOc2.fzqM.fzqM.fRes.fRes.fRes.gCTs.gCTs.f-3-.f-3-.fS86.fS86.fS86.fqJ8.fqJ8.fqJ8.gCjU.gbdO.gbdO.gbdO.gD0E.gD0E.gD0E.cOMQ.cOMQ.cOMQ.fSNu.fSNu.fSNu.gCmc.gCmc.gCmc.gDCk.gDCk.gDCk.fRf0.gCz6.gCz6",
      date: "2026-12-25",
    },
  },
  エイラビショップ: {
    summary: "聖冬の祈り・エイラの進化で祈祷を設置し、回復が起きる前に味方を並べます。ターン終了時に育った盤面を次の攻撃につなげるデッキです。",
    recipe: [[10962310, 3], [10861110, 3], [10863210, 3], [11103310, 3], [11163110, 3], [10962110, 2], [11163310, 3], [11164120, 3], [10061210, 2], [10864120, 3], [11164110, 3], [10963210, 1], [10964110, 2], [10864110, 3], [10963110, 2], [10804120, 1]],
    source: "https://gamewith.jp/shadowverse-wb/596707",
    date: "2026-12-25",
    image: "https://img.gamewith.jp/img/2752fce25dfbf22045b43fe456dd55d5.png",
    portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.6.cOMQ.cOMQ.fDkO.fRes.fRes.fRes.fS9g.fS9g.fS9g.fSNk.fSNk.fSNk.fSNu.fSNu.fSNu.fqI-.fqI-.fqM6.fqM6.fqM6.fqYc.fqYc.fqaA.fqoE.fqoE.gMnE.gMnE.gMnE.gbNc.gbNc.gbNc.gbQk.gbQk.gbQk.gbdE.gbdE.gbdE.gbdO.gbdO.gbdO",
    historical: false,
    note: "別構築はミラクルアルミラージと地害の矯正者を採用。盤面を作る手段が異なります。",
    mulligan: [
      [11164110,"祈祷を場に出すために必要です。最初の1枚を確保します。"],
      [11164120,"エイラを引けていない時に、守護を置きながら高コストの候補を探せます。"],
      [11163110,"小型と相打ちを取れるうえ、残れば継続して回復できます。"],
    ],
    turns: [
      "朋友の学級で手札を補います。相手の展開が速ければ怠惰なつまみ食いで小型を並べて、攻撃を受ける回数を減らします。",
      "エイラ本体と祈祷のために場を2枠空けておきます。進化後は、終了時に回復する祝宴の踊り手・ユニコを守る価値が高まります。",
      "祈祷がある時は、回復の前に味方を並べます。逆に相手の全体除去が残っているなら、手札の小型は次の展開に残します。",
    ],
    counters: [
      "エイラが出る前に回復役を処理します。特にユニコを残すと、相手は後から出した味方まで強化できます。",
      "一斉に強化された直後に全体除去を使います。アミュレットに触れるなら祈祷が優先です。",
    ],
    refs: [
      ["シャドラボ・第11弾の連勝デッキ投稿一覧","https://svlabo.jp/blog-entry-2082.html"],
    ],
    variant: {
      author: "mitsuya",
      source: "https://x.com/328sv/status/2136047507444773272",
      recipe: [[10962310, 3], [10863210, 3], [11103310, 3], [11163110, 3], [10763210, 2], [10962120, 3], [11163310, 3], [10061210, 2], [10864120, 3], [11062310, 1], [11164110, 3], [10862120, 2], [10964110, 3], [10864110, 2], [10963110, 1], [11063110, 2], [10804120, 1]],
      portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.6.fqM6.fqM6.fqM6.gMnE.gMnE.gMnE.gbNc.gbNc.gbNc.fS9g.fS9g.fS9g.fqJ8.fqJ8.fqJ8.gbQk.gbQk.gbQk.f3lA.f3lA.cOMQ.cOMQ.fSNu.fSNu.fSNu.gbdE.gbdE.gbdE.gCmc.fRue.fRue.fqoE.fqoE.fqoE.fSNk.fSNk.fqYc.gCz6.gCz6.fDkO",
      date: "2026-12-24",
    },
  },
  監獄ビショップ: {
    summary: "元のコスト1から8までをそろえ、混迷の監獄・アズヴォルトで倒された味方を呼び戻します。必要なコストと場の空きの両方を管理します。",
    recipe: [[10761210, 3], [10662210, 3], [10762210, 3], [10863210, 3], [10763210, 3], [10603210, 2], [10663210, 3], [10661110, 3], [11164110, 2], [10963210, 3], [10964110, 2], [10764120, 3], [10963110, 2], [10903210, 2], [10664120, 3]],
    source: "https://gamewith.jp/shadowverse-wb/580404",
    date: "2026-12-25",
    image: "https://img.gamewith.jp/img/414280e5eb92160653cb9b4d29af3a3c.png",
    portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.6.eShA.eShA.egps.egps.egps.eh52.eh52.eh52.ehKg.ehKg.ehKg.ehYu.ehYu.ehYu.f3Fw.f3Fw.f3Fw.f3VY.f3VY.f3VY.f3lA.f3lA.f3lA.f3zO.f3zO.f3zO.fS9g.fS9g.fS9g.fbwg.fbwg.fqYc.fqYc.fqaA.fqaA.fqaA.fqoE.fqoE.gbdE.gbdE",
    historical: false,
    note: "アミュレット型との違いは、置く順序に加えて元のコストと破壊された味方の種類を管理する点です。",
    mulligan: [
      [10761210,"元のコスト1を埋められる札です。余ったPPで早めに使います。"],
      [10663210,"崇高の天書は4コストです。壊して得をするアミュレットとセットで残します。"],
      [10763210,"3コストを埋めながら相手の攻撃役を取り除けます。"],
    ],
    turns: [
      "陽光の耳飾り、救済の聖典、海蝕の三叉槍で低コストを埋めます。エンハンスで使ったPPと元のコストは区別して数えます。",
      "5コストはエイラや崇奉の怯者。6コストの神紋ユラティオで一掃し、7コストの誓言の幹部で体力を立て直します。",
      "監獄を置く前に未使用のコストと破壊済みの味方を確認。使い終えたアミュレットをアクトして、戻るフォロワーの枠を空けます。",
    ],
    counters: [
      "相手の強い守護には消滅を使います。破壊されたフォロワーの候補から外すと、監獄の展開を弱められます。",
      "監獄が割れるターンのために全体除去を残します。強化された守護を突破する手段がなければ、その前に攻め切る計画を立てます。",
    ],
    refs: [
      ["GameWith・ローテーションのデッキ一覧","https://gamewith.jp/shadowverse-wb/497197"],
    ],
  },
  クキシロビショップ: {
    summary: "霧巻花・クキシロを出した後は、自分のターンに1・3・5コストのカードを引くたび、守護か疾走が出ます。守りながら疾走の攻撃を重ねるデッキです。",
    recipe: [[10561120, 3], [10962310, 3], [10761210, 3], [11002110, 2], [10962120, 3], [10563210, 3], [10763210, 3], [10503310, 3], [10562120, 3], [10661110, 3], [10864120, 3], [11062310, 3], [10564120, 3], [11063110, 2]],
    source: "https://gamewith.jp/shadowverse-wb/537754",
    date: "2026-12-21",
    image: "https://img.gamewith.jp/img/88ccc339b6984b1bd30db79627538836.png",
    portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.6.e4IE.e4IE.e4IE.eIPW.eIPW.eIPW.eIf8.eIf8.eIf8.eIwA.eIwA.eIwA.eJ8O.eJ8O.eJ8O.egps.egps.egps.f3Fw.f3Fw.f3Fw.f3lA.f3lA.f3lA.fSNu.fSNu.fSNu.fqJ8.fqJ8.fqJ8.fqM6.fqM6.fqM6.f-3-.f-3-.gCmc.gCmc.gCmc.gCz6.gCz6",
    historical: true,
    note: "霧巻花・クキシロが対象外になったため、以下は第10弾当時の構築と立ち回りです。",
    mulligan: [
      [10564120,"7コストでも1枚は残します。先に確保すれば、手札を入れ替えるアミュレットをクレスト獲得後まで残せます。"],
      [10563210,"霧巻花・クキシロを引けているときに。3PPで5点を与え、場に残しておけば後で2枚引けます。"],
      [10763210,"早くから攻める相手に残します。置いたときの4点で1体を倒し、アクトの2点は次の相手に回せます。"],
    ],
    turns: [
      "霧巻花・クキシロがなければ陽光の耳飾りで探します。すでに持っているなら、手札をランダムに2枚戻す堅固なる霧巻花のアクトは後回しにします。",
      "窮鼠の斎女を進化させれば、登場時と進化時のドローで相手全体に計2点。あと1点あれば一掃できるときは、陽光の耳飾りのアクトをここで使います。",
      "霧巻花・クキシロの突進で相打ちを狙い、場に空きを作ってから追加で引きます。ホーリーファルコンが出るかはランダム。必要な打点があと2点ならミラクルアルミラージ用の3PPを残します。",
    ],
    counters: [
      "相手が7PPになる直前に複数の攻撃役を並べ、霧巻花・クキシロの突進だけで処理しきれない盤面を作ります。体力3以下ばかりだと全体除去に弱いので注意。",
      "クレストが付いた後は、守護でホーリーファルコンを止めます。攻撃を通す必要がなければ、攻撃力の低い清純なる白狐を残して次の疾走が出る枠を減らせます。",
    ],
    refs: [
      ["Dexel・小判鮫さんのクキシロビショップ解説","https://beyond-dexel.com/deck-bishop-20261204/"],
      ["Shadowverse Magazine・霧巻花・クキシロのクレスト","https://shadowverse-magazine.com/svwb/cardpack/all-cards/c10564120/"],
    ],
  },
  アミュレットビショップ: {
    summary: "救済の聖典を壊す時機を選び、除去と回復を一度に行います。終盤に旧き天書・リアントースで破壊できるアミュレットも残しておきます。",
    recipe: [[10062210, 3], [10761210, 3], [10962310, 3], [10662210, 3], [10762210, 2], [10863210, 3], [10763210, 3], [11063310, 1], [11164120, 2], [10603210, 1], [10663210, 3], [10664110, 3], [10661110, 3], [10963210, 1], [10764120, 3], [10664120, 3]],
    source: "https://gamewith.jp/shadowverse-wb/546339",
    date: "2026-12-25",
    image: "https://img.gamewith.jp/img/5022d0a49516e608fd79db219799ed57.png",
    portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.6.cOc2.cOc2.cOc2.eShA.egps.egps.egps.eh52.eh52.eh52.ehKg.ehKg.ehKg.ehYk.ehYk.ehYk.ehYu.ehYu.ehYu.f3Fw.f3Fw.f3Fw.f3VY.f3VY.f3lA.f3lA.f3lA.f3zO.f3zO.f3zO.fS9g.fS9g.fS9g.fqM6.fqM6.fqM6.fqaA.gD0E.gbdO.gbdO",
    historical: false,
    note: "白雪の翼・アイテールから高コストの守護を探せる型です。混迷の監獄・アズヴォルトは採用していません。",
    mulligan: [
      [10662210,"早く置けばカウントが進み、崇高の天書で壊す選択肢も生まれます。"],
      [10763210,"登場時とアクトで別々のフォロワーを処理できます。"],
      [10663210,"救済の聖典とセットなら、相手が展開した時にすぐ効果を使えます。"],
    ],
    turns: [
      "序盤に救済の聖典を置きます。相手が横に広げてきた時は無欠の時計を使い、聖典のダメージで倒せる体力に調整します。",
      "崇高の天書で自分のアミュレットを破壊すると2PP戻ります。回復したPPで次のアミュレットを置けるよう順番を決めます。",
      "信仰値が10に届くならリアントースの終了時効果を狙います。天書の深淵で自分のアミュレットを割るたびに相手へ2点入ります。",
    ],
    counters: [
      "救済の聖典が割れる前に体力2以下のフォロワーを増やし過ぎず、先に攻撃しておきます。",
      "相手のアミュレットが3枚以上あるとイニシアが消滅に加えて回復も行います。消滅で数を減らせるなら狙い目です。",
    ],
    refs: [
      ["GameWith・ローテーションのデッキ一覧","https://gamewith.jp/shadowverse-wb/497197"],
    ],
  },
  消滅ビショップ: {
    summary: "亜教の偶像で消滅させた相手のフォロワーを味方にします。地害の兎のように破壊するとダメージを受ける相手には、消滅で対応します。",
    recipe: [[10761210, 3], [10803310, 3], [10862310, 2], [11062110, 3], [11063310, 3], [10763210, 3], [10701310, 1], [10661110, 3], [10864120, 3], [11062310, 3], [10964110, 2], [11064110, 3], [11064120, 3], [10762120, 2], [11063110, 3]],
    source: "https://gamewith.jp/shadowverse-wb/585646",
    date: "2026-12-18",
    image: "https://img.gamewith.jp/img/55fc20a687e2bcbbe2e5ef18d55efcd9.png",
    portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.6.egps.egps.egps.eqd-.f3Fw.f3Fw.f3Fw.f3U8.f3U8.f3lA.f3lA.f3lA.fDXk.fDXk.fDXk.fRxc.fRxc.fSNu.fSNu.fSNu.fqoE.fqoE.gCjU.gCjU.gCjU.gCmc.gCmc.gCmc.gCz6.gCz6.gCz6.gD0E.gD0E.gD0E.gDCk.gDCk.gDCk.gDCu.gDCu.gDCu",
    historical: false,
    note: "第11弾でも全40枚が使用できる前弾の構築例です。新弾の採用実績とは区別しています。",
    mulligan: [
      [10661110,"2PPの結晶で置くと、5ターン目に必殺と守護を持つ本体が出ます。次のターンに偶像を出す余裕を作れます。"],
      [10763210,"序盤からフォロワーが並ぶ相手に。最初の4点とアクトの2点を別々の相手に使えば、1枚で2体を倒せます。"],
      [11064120,"2〜3ターン目に使えるカードがそろえば1枚残します。6PPで出してすぐ進化できるよう、進化権も確保します。"],
    ],
    turns: [
      "低コストのフォロワーを並べるテンポエルフ戦では、脅威の残滓を5PPまで取っておくと体力3以下をまとめて消滅できます。兎ビショップ戦は地害の兎のラストワードを止めるために使います。",
      "亜教の偶像を進化させる前に、本体とコピーの計2枠を確保。コピーではファンファーレが働かないので、同じ大きさなら疾走や守護が付いている相手を選びます。",
      "偶像が残っていれば、伝達の聖鳥で守護を消滅させて自分の守りに変え、聖鳥で攻撃。地害の矯正者を使う場合は本体、兎2体、コピーの計4枠が空くように先に相打ちを狙います。",
    ],
    counters: [
      "相手が6PPになる直前は、大きな疾走や守護を場に残すと逆利用されます。手札に選択肢があれば、ファンファーレで仕事を終えるフォロワーから使います。",
      "亜教の偶像には威圧とオーラがあるため、対象を選ばない全体除去を残します。除去できないときは、攻撃できない偶像よりもコピーされた攻撃役を優先して倒します。",
    ],
    refs: [
      ["note・もかしんさんの亜教の偶像解説","https://note.com/_m_k_s_n_/n/n56a0fe71eb9e"],
      ["シャドバWB攻略Wiki・消滅と場の空き枠","https://shadowversewbwiki.com/rabbit-bishop-guide-2026-10/"],
    ],
  },
  N人形ネメシス: {
    summary: "ニュートラルカードと操り人形を組み合わせた構築です。ワンダーフェスタ・アリスの進化でクレストを狙い、氷塊の人形師で守護を並べます。",
    recipe: [[11071310, 3], [10071120, 3], [10072210, 2], [10772310, 2], [10874120, 3], [11172310, 3], [11173110, 3], [10773110, 3], [11104120, 3], [11172110, 3], [10972120, 3], [10974120, 3], [10673110, 3], [11174110, 3]],
    source: "https://x.com/lyricalium/status/2136138045493760030",
    date: "2026-12-25",
    image: "https://pbs.twimg.com/media/HaUWOvNaoAA8vam?format=jpg&name=900x900",
    portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.7.gEzE.gEzE.gEzE.cQnG.cQnG.cQnG.fUq8.fUq8.fUq8.gdps.gdps.gdps.f5zM.f5zM.gddM.gddM.gddM.cR2I.cR2I.gMzu.gMzu.gMzu.f69s.f69s.f69s.gdaE.gdaE.gdaE.fslO.fslO.fslO.ftEe.ftEe.ftEe.ejlM.ejlM.ejlM.ge3U.ge3U.ge3U",
    author: "まーにゃ・うらら姫",
    historical: false,
    note: "マリガンと立ち回りは、まーにゃ・うらら姫さんの人形型をもとに解説します。",
    mulligan: [
      [10071120,"改良型・操り人形を手に入れ、序盤の取り合いに使えます。"],
      [10072210,"複数の小型に備えて人形をためます。手札が埋まりそうなら早めに使います。"],
      [11172110,"人形を確保できる手札なら、進化ターンにまとめて守護を付けられます。"],
    ],
    turns: [
      "マリオネットランサーやドールズシアターから得た人形で小型を処理。次に氷塊の人形師を進化できるなら人形を少し残します。",
      "味方の人形を出してから氷塊の人形師を進化します。人形師自身が出す改良型・操り人形のためにも場を空けておきます。",
      "オーキス＆ツヴァイは本体とロイド、ヴィクトリアで3枠使います。次のターンはナイフストリンガーを先に出して人形の登場で打点を加えます。",
    ],
    counters: [
      "手札に人形をためる余裕を与えないよう、序盤から処理が必要なフォロワーを出します。",
      "氷塊の人形師はオーラを持ちます。対象を選ばない全体除去なら、守護が付いた人形もまとめて処理できます。",
    ],
    refs: [
      ["シャドラボ・第11弾の連勝デッキ投稿一覧","https://svlabo.jp/blog-entry-2082.html"],
    ],
    variant: {
      author: "RIDDLE 折り紙",
      source: "https://x.com/Origami_sv/status/2136038143442956604",
      recipe: [[10071120, 3], [10072210, 3], [10772310, 2], [10874120, 3], [11172310, 3], [11002110, 3], [11103110, 3], [11104120, 3], [11172110, 3], [11104110, 3], [10972120, 2], [11102110, 3], [10974120, 3], [11174110, 3]],
      portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.7.cQnG.cQnG.cQnG.fUq8.fUq8.fUq8.f5zM.f5zM.gddM.gddM.gddM.cR2I.cR2I.cR2I.f-3-.f-3-.f-3-.gMk6.gMk6.gMk6.gMzu.gMzu.gMzu.gdaE.gdaE.gdaE.gMzk.gMzk.gMzk.gMUU.gMUU.gMUU.fslO.fslO.ftEe.ftEe.ftEe.ge3U.ge3U.ge3U",
      date: "2026-12-24",
    },
  },
  融合ネメシス: {
    summary: "人滅の資産家で物証を手に入れ、融合する順番で相手の盤面を削ります。ランペイジで体力の上限を下げてから残りを詰めます。",
    recipe: [[10703210, 2], [11003210, 3], [11073310, 3], [10072210, 3], [11001110, 2], [11071110, 3], [11173110, 2], [11002110, 2], [11072110, 3], [11074120, 3], [10874110, 1], [11072310, 2], [10974120, 3], [11073110, 3], [10804110, 1], [11074110, 3], [11174110, 1]],
    source: "https://gamewith.jp/shadowverse-wb/585592",
    date: "2026-12-25",
    image: "https://img.gamewith.jp/img/07fe57d4c393d4f3d2cd8567c869cff1.png",
    portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.7.cR2I.cR2I.cR2I.er5g.er5g.fDkE.fUp-.ftEe.ftEe.ftEe.fzqM.fzqM.f-3-.f-3-.f-LA.f-LA.f-LA.gEw6.gEw6.gEw6.gF9k.gF9k.gF9k.gFCs.gFCs.gFPM.gFPM.gFPM.gFSU.gFSU.gFSU.gFe-.gFe-.gFe-.gFf8.gFf8.gFf8.gdps.gdps.ge3U",
    historical: false,
    note: "別構築はウィンターハート・オーキス＆ツヴァイを2枚に増やし、終盤の選択肢を広げています。",
    mulligan: [
      [11071110,"序盤の守護と融合の素材を同時に用意できます。"],
      [11072110,"物証を2枚補い、進化すれば融合先も探せます。"],
      [11073310,"物証を作る札があるなら、回復と大型の処理を見込んで残します。"],
    ],
    turns: [
      "人滅の執事で攻撃を受け、手札に物証をためます。理想郷・ニーゲルヘリアを引いたら、融合に使うか場で引き直すかを選びます。",
      "人滅の資産家を出した後にアミュレットを融合します。全体に1点入るので、先に相手の小型の体力をそろえておくと効率的です。",
      "人滅の三悪・ランペイジに融合したかを確認してから出します。相手の最大体力を半分にした後は疾走の攻撃を優先します。",
    ],
    counters: [
      "資産家を残すと融合のたびに全体が削られます。体力1の味方を展開する前に倒しておきます。",
      "ランペイジは選んだ相手と同名のフォロワーを全て破壊します。同じ名前の守護だけで固めないようにします。",
    ],
    refs: [
      ["シャドラボ・第11弾の連勝デッキ投稿一覧","https://svlabo.jp/blog-entry-2082.html"],
    ],
    variant: {
      author: "えるたそ",
      source: "https://x.com/Fn_1011Mirin/status/2136066657047159270",
      recipe: [[10703210, 2], [11003210, 3], [11073310, 3], [10072210, 2], [11001110, 3], [11071110, 3], [11002110, 2], [11072110, 3], [11074120, 3], [10874110, 1], [11072310, 3], [10974120, 3], [11073110, 3], [10804110, 1], [11074110, 3], [11174110, 2]],
      portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.7.er5g.er5g.f-LA.f-LA.f-LA.gFSU.gFSU.gFSU.fzqM.fzqM.fzqM.gEw6.gEw6.gEw6.cR2I.cR2I.f-3-.f-3-.gF9k.gF9k.gF9k.gFf8.gFf8.gFf8.fUp-.gFCs.gFCs.gFCs.ftEe.ftEe.ftEe.gFPM.gFPM.gFPM.fDkE.gFe-.gFe-.gFe-.ge3U.ge3U",
      date: "2026-12-24",
    },
  },
  融合AFネメシス: {
    summary: "序盤はアーティファクトで盤面を取り、物証は融合のために確保します。終盤はランペイジとオーキス＆ツヴァイを相手の体力で選びます。",
    recipe: [[10771310, 3], [11073310, 3], [10772110, 2], [10874120, 3], [11001110, 3], [11071110, 1], [10773110, 3], [11072110, 3], [11074120, 3], [10774120, 1], [10874110, 3], [11072120, 1], [10974120, 3], [10774110, 3], [11074110, 2], [11174110, 3]],
    source: "https://x.com/doradora_3sv/status/2136097211864015315",
    date: "2026-12-24",
    image: "https://pbs.twimg.com/media/HaTuZFbbgAAKtjP?format=jpg&name=small",
    portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.7.f5jk.f5jk.f5jk.gFSU.gFSU.gFSU.fzqM.fzqM.fzqM.f5wE.f5wE.fUq8.fUq8.fUq8.gEw6.f69s.f69s.f69s.gF9k.gF9k.gF9k.gFf8.gFf8.gFf8.f6Pe.fUp-.fUp-.fUp-.gF9u.ftEe.ftEe.ftEe.f6PU.f6PU.f6PU.gFe-.gFe-.ge3U.ge3U.ge3U",
    author: "どらちゃま",
    historical: false,
    note: "どらちゃまさんの融合AF型です。ランペイジ2枚、スカーレット3枚、オーキス＆ツヴァイ3枚を併用します。",
    mulligan: [
      [10771310,"アーティファクトの種類を補う札です。手札にない種類を選びます。"],
      [10773110,"アナライズアーティファクトで盤面に触れ、種類も増やせます。"],
      [11072110,"融合素材を得ながら、進化で不足する融合先を探せます。"],
    ],
    turns: [
      "ストリートランとチルスケーターで種類が重ならないようにします。ワイルドキャスターでアナライズを出せるならエンシェントを選びます。",
      "最凶の収容で相手の大型を倒すには証拠が必要です。人滅の資産家がいる時に融合し、全体ダメージも利用します。",
      "相手の体力が高ければ融合済みのランペイジで最大値を下げます。すでに削れている時はオーキス＆ツヴァイで盤面を作り直します。",
    ],
    counters: [
      "人滅の資産家は小型を並べる前に処理します。融合に全体ダメージが付かないだけでも盤面を保ちやすくなります。",
      "アーティファクトの種類を数え、スカーレットの全体ダメージで守護が全滅しないようにします。",
    ],
    refs: [
      ["シャドラボ・第11弾の連勝デッキ投稿一覧","https://svlabo.jp/blog-entry-2082.html"],
    ],
  },
  人形AFネメシス: {
    summary: "アーティファクトの種類を増やす間、操り人形で盤面を整えます。ミューで攻めるか、オーキス＆ツヴァイまで待つかを相手の体力で決めます。",
    recipe: [[10771310, 3], [11171110, 2], [10072210, 3], [10772110, 3], [10772310, 1], [10874120, 3], [11172120, 2], [11172310, 3], [10773110, 3], [10773310, 1], [10872120, 1], [10774120, 3], [10874110, 1], [11072120, 2], [10974120, 3], [10774110, 3], [11174110, 3]],
    source: "https://gamewith.jp/shadowverse-wb/503019",
    date: "2026-12-25",
    image: "https://img.gamewith.jp/img/3a13af451069c67f2425ad25318c87bd.png",
    portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.7.cR2I.cR2I.cR2I.f5jk.f5jk.f5jk.f5wE.f5wE.f5wE.f5zM.f69s.f69s.f69s.f6C-.f6PU.f6PU.f6PU.f6Pe.f6Pe.f6Pe.fUKu.fUp-.fUq8.fUq8.fUq8.ftEe.ftEe.ftEe.gF9u.gF9u.gdKc.gdKc.gdaO.gdaO.gddM.gddM.gddM.ge3U.ge3U.ge3U",
    historical: false,
    note: "GameWithのAFネメシスにあたる人形併用型です。別構築ではプレジャーコネクター・ラズリも2枚入ります。",
    mulligan: [
      [10771310,"手札にない種類を選べます。チルスケーターと一緒ならアナライズを優先します。"],
      [11172120,"バリアを持つキャッスルアーティファクトを確保し、種類数を伸ばせます。"],
      [10773110,"アナライズアーティファクトを出して、すぐに盤面の交換ができます。"],
    ],
    turns: [
      "手札に加えただけのアーティファクトは種類数に入りません。同じ種類を使い切る前に、別の種類を場に出す余裕を作ります。",
      "奮励の追走・ミューの進化で相手の場を削ります。超進化を使う時はエンシェントを含めて3種類に届くか確認します。",
      "虚刻のアナテマ・スカーレットで守護を削れるならそのまま攻撃。長引くなら操り人形を残し、オーキス＆ツヴァイにつなぎます。",
    ],
    counters: [
      "ミューが残ると次のアーティファクトでも除去が飛びます。攻撃力の低い味方を守るよりミューを倒すことを優先します。",
      "相手が場に出した種類を数え、スカーレットのダメージを上回る体力の守護を用意します。",
    ],
    refs: [
      ["シャドラボ・第11弾の連勝デッキ投稿一覧","https://svlabo.jp/blog-entry-2082.html"],
    ],
    variant: {
      author: "回帰する抱擁・さぶろー",
      source: "https://x.com/sukonanndayone/status/2136180775615971644",
      recipe: [[10771310, 3], [11171110, 1], [10072210, 2], [10772110, 3], [10874120, 3], [11172120, 2], [11172310, 3], [11173110, 2], [10773110, 3], [10872120, 2], [10774120, 3], [10874110, 2], [11072120, 2], [10974120, 3], [10774110, 3], [11174110, 3]],
      portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.7.gdKc.f5jk.f5jk.f5jk.f5wE.f5wE.f5wE.fUq8.fUq8.fUq8.gdaO.gdaO.gdps.gdps.gddM.gddM.gddM.cR2I.cR2I.f69s.f69s.f69s.fUKu.fUKu.f6Pe.f6Pe.f6Pe.fUp-.fUp-.gF9u.gF9u.ftEe.ftEe.ftEe.f6PU.f6PU.f6PU.ge3U.ge3U.ge3U",
      date: "2026-12-25",
    },
  },
  ハイランダーネメシス: {
    summary: "束刃の咎人・カットスロートだけを3枚採用。進化で必殺持ちを引いた後、デッキ内の重複をなくしてクレストの獲得を狙います。",
    recipe: [[10771310, 1], [10871130, 1], [10971110, 1], [10972310, 1], [10974110, 3], [11073310, 1], [10071120, 1], [10072210, 1], [10674120, 1], [10772110, 1], [10803110, 1], [10874120, 1], [11001110, 1], [11071110, 1], [11173110, 1], [11173310, 1], [10602210, 1], [10702110, 1], [10773110, 1], [10872120, 1], [10973310, 1], [11002110, 1], [11072110, 1], [11074120, 1], [11104120, 1], [10774120, 1], [10971120, 1], [10972110, 1], [10874110, 1], [10973110, 1], [11072120, 1], [10674110, 1], [10974120, 1], [10673110, 1], [10774110, 1], [11074110, 1], [11174110, 1], [11174120, 1]],
    source: "https://gamewith.jp/shadowverse-wb/573928",
    date: "2026-12-25",
    image: "https://img.gamewith.jp/img/1adcea5305443469cbc8e75015d61cf6.png",
    portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.7.cQnG.cR2I.eSRY.ejlM.ej--.ej_8.eqqU.f5jk.f5wE.f69s.f6PU.f6Pe.fDUc.fU5Q.fUKu.fUp-.fUq8.fsVc.fsVm.fslE.fsoM.fs-s.ft1-.ftEU.ftEU.ftEU.ftEe.fzqM.f-3-.gEw6.gF9k.gF9u.gFSU.gFe-.gFf8.gMzu.gdps.gds-.ge3U.ge3e",
    historical: false,
    note: "別構築では氷塊の人形師や人形の増産を各1枚加え、人形の動きを厚くしています。",
    mulligan: [
      [10974110,"進化を使うターンまでに手元に置いておきたい軸です。"],
      [10972310,"カットスロートを探す札です。捨てても困らない手札と合わせて使います。"],
      [10071120,"改良型・操り人形を確保し、序盤に複数の攻撃を受けるのを防ぎます。"],
    ],
    turns: [
      "屈辱なる放逐で何を捨てるかは対面で決めます。速い相手には軽い除去を、遅い相手には終盤の勝ち筋を残します。",
      "カットスロートを進化させる前に、すでに引いた枚数を確認します。重複判定は進化時に必殺持ちを引いた後です。",
      "静寂を齎す者・ヴィズヤは手札を全て捨てます。疾走で勝てる手札なら先に使い、相手の大量展開を止めたい時にヴィズヤを選びます。",
    ],
    counters: [
      "序盤から盤面を作り、相手がカットスロート以外に進化を使わざるを得ない状況を作ります。",
      "ヴィズヤが出る直前に全戦力を並べるとターン終了時に破壊されます。手札から出せる打点を確保します。",
    ],
    refs: [
      ["シャドラボ・第11弾の連勝デッキ投稿一覧","https://svlabo.jp/blog-entry-2082.html"],
    ],
    variant: {
      author: "ヘイム",
      source: "https://x.com/heimu_v0122v/status/2136241633184346286",
      recipe: [[10771310, 1], [10871130, 1], [10971110, 1], [10972310, 1], [10974110, 3], [11073310, 1], [10071120, 1], [10072210, 1], [10674120, 1], [10772110, 1], [10874120, 1], [11071110, 1], [11172120, 1], [11172310, 1], [11173110, 1], [11173310, 1], [10702110, 1], [10773110, 1], [10872120, 1], [10973310, 1], [11002110, 1], [11072110, 1], [11074120, 1], [11103110, 1], [10774120, 1], [10971120, 1], [10972110, 1], [11172110, 1], [10874110, 1], [10973110, 1], [11071120, 1], [10674110, 1], [10974120, 1], [10673110, 1], [10774110, 1], [11074110, 1], [11174110, 1], [11174120, 1]],
      portal: "https://shadowverse-wb.com/ja/deck/detail/?hash=1.7.cQnG.cR2I.ejlM.ej--.ej_8.eqqU.f5jk.f5wE.f69s.f6PU.f6Pe.fU5Q.fUKu.fUp-.fUq8.fsVc.fsVm.fslE.fsoM.fs-s.ft1-.ftEU.ftEU.ftEU.ftEe.f-3-.gEw6.gEwG.gF9k.gFSU.gFe-.gFf8.gMk6.gdaE.gdaO.gddM.gdps.gds-.ge3U.ge3e",
      date: "2026-12-25",
    },
  },
};

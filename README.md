# FUEL included

[公開版を縦画面で開く](https://fuel-included.proto-jp.workers.dev/)

赤い岩の門から、砂丘、涸れ川、台地、塩湖へ。バイクで好きな方角に走る、縦画面専用の Web ゲームです。横向きにすると走行と音を止め、縦に戻すと再開します。PC でも縦長のウィンドウで開いてください。コース制限やゴールはありません。原点から各方向に 8 km を超えても地形を生成し続けます。

## 起動

Node.js と pnpm を使います。依存関係を導入済みなら、そのまま `pnpm run dev` で開発サーバーを起動できます。新しい環境では先に `pnpm install --frozen-lockfile` を実行してください。オフラインでスクリプトを実行できるよう、pnpm の実行前の自動インストールを無効にしています。

| コマンド | 用途 |
| --- | --- |
| `pnpm run dev` | 開発サーバーを起動 |
| `pnpm run typecheck` | TypeScript の型検査 |
| `pnpm run test` | Vitest を一度実行 |
| `pnpm run build` | 配信用の静的ファイルを `dist/` に出力 |
| `pnpm run preview` | ビルド結果をローカルで配信 |

## 遊び方

画面をタップすると発進します。そのまま押し続けると加速します。操作ボタンは走行中ずっと表示され、押すと濃くなります。最初の直線で加速すると小さな尾根を飛び越えられます。

| 操作 | タッチ | キーボード |
| --- | --- | --- |
| 加速 | 右側を押し続ける | W または ↑ |
| 操舵 | アクセルを押した指、または左側の指を左右に滑らせる | A / D または ← / → |
| ブレーキ、低速で後退 | 加速している指を下に約 50 px 引くか、アクセル左の下向き矢印を押す | S、↓ またはスペース |
| ジャンプ | アクセルの上のジャンプボタンを短押し。長押しで溜め、離すか約 0.55 秒で自動踏み切り | J |
| 前転・後転 | 空中で上・下にスライド | I / K |
| 左・右ひねり | 空中で左・右にスライド | U / O |
| 復帰 | 右上の回転矢印 | R |

ジャンプを押したまま最大まで溜めると、その指で続けて技を出せます。アクセルを押した指でも空中でスライドできます。一度はじくと 1 回転、倒したままなら滞空時間に合わせて連続回転します。着地を決めると加速し、続けて跳ぶと連続記録を伸ばせます。大きく姿勢が崩れたときは約 0.5 秒で自動復帰します。

アクセルだけで岩山や砂丘を登れます。頂上の手前で溜めて跳ぶと、より遠くまで飛べます。岩やサボテン、電柱、目印を通過しても減速しません。

旋回中にブレーキをかけると後輪が流れます。右上のスピーカーで消音できます。上部の矢印は未発見の目印のうち最も近いものを指します。10 か所の発見状況、最高速、最長ジャンプ、最高連続回転数をシードごとにこの端末に保存します。自己ベストは停車時に表示します。保存できない環境では、その回のプレイ中のみ記録します。

## 公開手順

Cloudflare の `prototyping` アカウントで Worker `fuel-included` を更新します。公開先は https://fuel-included.proto-jp.workers.dev/ です。`cf` で認証した環境で以下を順に実行します。

1. `pnpm run typecheck` と `pnpm run test` を通し、`pnpm run build` で `dist/` を作ります。
2. ローカルで下記の両描画方式と復帰を検査してから、`pnpm exec cf deploy --dry-run ./dist` で対象を確認します。`dist/` には `index.html`、ハッシュ付き JS（WebGPU 用の別チャンクを含む）・CSS、manifest、アイコン、共有用画像（`ogp-v1.jpg`）、`licenses/`、設定用の `_headers` だけを含めます。
3. `pnpm run deploy` で確認済みの `dist/` を静的配信します。HTML は毎回再検証し、`/assets/` 以下は 1 年間キャッシュします。

旧 URL の Worker `kouya-rider` は `legacy/static/_redirects` だけを配信し、パスとクエリを保って新 URL に 301 転送します。通常の公開では更新しません。

## LINE ミニアプリとして開く

1. [LINE Developers コンソール](https://developers.line.biz/console/) で LINE ミニアプリチャネルを作成し、［ウェブアプリ設定］で対象環境のエンドポイント URL に `https://fuel-included.proto-jp.workers.dev/` を設定します。
2. `.env.example` を `.env.local` にコピーし、同じ環境の LIFF ID を `VITE_LIFF_ID` に設定します。秘密鍵は入れません。[開発・審査・本番で ID が異なります](https://developers.line.biz/ja/docs/line-mini-app/discover/console-guide/)。
3. 上の公開手順で再ビルド・再配備し、対象環境の LIFF URL（`https://miniapp.line.me/{LIFF_ID}`）を LINE で開きます。このビルドが使える ID は一度に 1 つです。

ID がある場合だけ起動時に `@line/liff` を動的に読み込みます。描画は初期化を待ちません。外部ブラウザでの自動ログインを無効にし、アプリからログインやプロフィール取得を呼び出しません。初期化に失敗しても走行を続けられます。

## 全画面とホーム画面

描画は表示可能な領域の端まで広げ、文字と操作は安全領域の内側に置きます。[Android Chrome など](https://web.dev/articles/fullscreen)で Fullscreen API が使える場合、最初のプレイ操作で 1 回だけ全画面を要求します。[ナビゲーションの非表示はブラウザへの希望](https://fullscreen.spec.whatwg.org/#dom-element-requestfullscreen)です。拒否された場合も走行でき、手動で抜けたあとは右上の全画面ボタンで再開できます。

- **iPhone Safari** では通常のゲーム要素の全画面化を前提にできません。[WebKit の正式対応の案内](https://webkit.org/blog/13966/)は macOS と iPadOS が対象で、[iPhone の対応課題](https://bugs.webkit.org/show_bug.cgi?id=206854)は未解決です。API がなければ Safari の表示領域を使います。
- **ホーム画面** では対応環境で縦向きの fullscreen、次に standalone を指定します。iOS 26 では[「Web アプリとして開く」をオン](https://webkit.org/blog/17333/)にして追加してください。[ステータスバーの下にも描画](https://developer.apple.com/library/archive/documentation/AppleApplications/Reference/SafariHTMLRef/Articles/MetaTags.html)します。OS の表示が残ることがあります。
- **LINE ミニアプリ** は [Full 固定でモジュールモードを設定できません](https://developers.line.biz/ja/docs/line-mini-app/discover/introduction/)。[ヘッダー全体も各部品も非表示にできません](https://developers.line.biz/ja/docs/line-mini-app/discover/ui-components/)。通常の LIFF アプリは[コンソールでサイズを Full に設定](https://developers.line.biz/ja/docs/liff/registering-liff-apps/)し、その場合のみモジュールモードでアクションボタンを隠せます。
- **LINE のトークから通常 URL を開く場合** は [LIFF ブラウザと異なり、画面サイズを指定できません](https://developers.line.biz/ja/docs/liff/differences-between-liff-browser-and-line-in-app-browser/)。[LIFF の WebView の仕様](https://developers.line.biz/ja/docs/liff/overview/)を含め、LINE 内での Fullscreen API の許可を保証する公式記載は確認できませんでした。利用できる機能だけを使い、LINE の UI を操作しません。

## 描画方式

まず WebGL 2 で操作できます。`navigator.gpu` でアダプターとデバイスを取得できた場合だけ `src/gpu/device.ts` を動的に読みます。追加機能や上限の引き上げは要求しません。WGSL のコンパイル情報、5 本の非同期パイプライン、別の非表示 canvas での初回描画、GPU キュー完了とエラースコープを確認してから WebGPU に切り替えます。

- `?gpu=webgl` で WebGL 2 に固定します。`?gpu=webgpu` は再試行制限を無視して WebGPU を指定します。起動や走行に問題があればどちらも安全に WebGL 2 で続行します。指定なしの場合は失敗後 24 時間、同じブラウザでの再試行を控えます。保存できないときはそのページ内だけです。
- `window.__game.backend` は WebGL2 / WebGPU、`gpuState` は切り替え段階、`fallback` は理由です。API は非対応、WAIT は再試行待ち、ADP はアダプター、DEV はデバイス、LOAD は追加コード、PIPE はシェーダーやパイプライン、FRAME は描画、TIME はタイムアウト（準備、初回送信それぞれ 8 秒）、LOST はデバイス喪失、ERR は未捕捉の GPU エラー、SLOW は約 5 秒連続 24 fps 未満です。
- 物理、地形の格子と三角形、視点、景物、土煙、画質調整は共通です。WebGPU は表示中の地形データを更新し、復帰時には WebGL 側が未反映の格子を再送します。バイクの状態はそのままです。安定した 30 fps を低速扱いしません。

## ブラウザ確認

常に画面左上に描画方式、復帰理由、fps、1 フレームの JS 処理時間（約 0.4 秒間の平均、GPU 完了待ちを含まない）、画質 Q0〜Q3、描画解像度を表示します。`window.__game` も有効です。両方とも `src/main.ts` の `DEBUG` を `false` にすると無効になります。URL の `?seed=sunset` で世界を指定できます。同じ `seed` は同じ地形と景物を生成します。省略時は `sunset` です。デバッグ操作だけでも走行を開始できますが、音を確認するときは最初に画面をタップしてください。

```js
const g = window.__game
g.teleport(0, 0, 0)
g.setTime(17.22)
g.setInput({ gas: 1 }) // 最初の尾根から石門へ
// 数秒走ってから確認
console.log(g.position, g.speed, g.fps, g.drawCalls, g.quality, g.airborne)
g.setInput({ steer: 0.8, brake: 1 })
g.setInput(null) // 手動操作に戻す
```

- `position` はメートル単位の x, y, z とラジアン単位の yaw。前方は +Z、右は +X、上は +Y。速度は km/h、`drawCalls` は影を含む直近のフレームの描画回数、`quality` は 0〜3 です。
- `setInput` は gas と brake が 0〜1、steer が −1〜1。ジャンプは `g.setInput({gas:1,jump:1})` で溜め、`g.setInput({gas:1,flip:1})` で離して前転。flip は前後、roll は左右（+1 が前転・右ひねり、−1 が後転・左ひねり）。未指定の軸は 0。テレポート、非表示、フォーカス喪失、回転でも解除されます。
- `teleport(x, z, yaw = 0)` は速度をリセットします。`g.teleport(-880, 0)` で砂丘、`g.teleport(1510, 1400)` で塩湖、`g.teleport(8100, -8100)` で遠方の精度を確認できます。`g.surface` は路面、`g.sites` は目印一覧です。
- `g.setTime(12)` で昼、`g.setTime(23)` で夜になります。変更後も時計は進みます。`g.records` の speed は km/h、jump は m、combo は最高連続回転数、found は目印一覧の順に対応するビット列です。
- `elapsed` は走行秒数、`airSeconds` は滞空秒数、`contactRatio` は接地した物理ステップの割合（0〜1）です。テレポートで集計をリセットします。`steer` は操舵、`slide` は横滑りの強さと向きです。
- `dustCount` は生存中の土煙の粒子数、`dustInView` はカメラの視野と交差する粒子数です。地形による遮蔽や透明度は後者の数に反映しません。`kicks` は反応した小物、`breaks` はそのうち砕けた物の数です。電柱は `g.teleport(-6.84, 0); g.setInput({gas:1})` で正面から試せます。
- `pose` は姿勢と技のクォータニオン、`rotation` は技の軸・角度・回転数、`charge` は溜め（0〜1）、`trick` は技名・着地結果・連続数、`controls` は操作入力、`clearance` は地面との高低差、`gliding` は滑空中かどうかです。`g.teleport(-151,80); g.setInput({gas:1})` で岩山からの飛行を試せます。
- `frameMs` と `resolution` は画面の計測値、`shaderMs` は初期化時のシェーダー関連処理の経過ミリ秒です。
- `reducedMotion` は OS の動きの軽減設定、`paused` は横向き、非表示、描画復帰待ちによる一時停止状態です。

実機では次の点を重点的に確認してください。

1. 360×640、390×844、430×932 と LINE のヘッダーで高さが縮んだ状態で、発進、片手操舵、二本指の旋回と制動、停車時の記録表示を確認します。横向きで一時停止し、縦に戻しても入力が残らないことを確認します。
2. 高速走行中のタイヤの接地、地形の境目、着地時の沈み込み、遠景の切り替え、砂丘と塩湖での滑り方を比較します。30 秒程度走って fps と画質を見ます。目標は中級機で 30 fps 以上、上位機で 60 fps です。
3. タブ切り替えや LINE のバックグラウンド移行で描画と音が止まり、復帰時に時間が飛ばないことを確認します。消音状態でも試してください。
4. 利用できる場合はコンソールで次を実行し、同じ位置で描画が戻ることを確認します。

```js
const ext = document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context')
if (ext) {
  ext.loseContext()
  setTimeout(() => ext.restoreContext(), 1500)
}
```

## 実装と検証範囲

- 最初の描画には素の WebGL 2 を使います。拡張は不要で、影は DEPTH_COMPONENT16、ノイズは RG8 を使います。描画は最大約 104 万画素で、安定した 30 fps では画質を維持します。地形の頂点、景物のインスタンス、粒子のバッファを直接管理し、描画負荷に合わせて解像度、描画距離、粒子数を調整します。three と @types/three は依存から外しました。エンジン、風、路面音は Web Audio で合成します。
- `src/world.ts` の高さを Float32 に丸め、`src/grid.ts` から同じ値を GPU に送ります。接地点は近景の 1 m 格子と同じ対角線で三角形を補間します。8 段階の格子の境界は粗い側の頂点にそろえ、境界手前で高さを補間します。描画原点を 64 m 単位で移します。
- バイクの運動は 1/120 秒刻みです。前後輪と進行方向の地面を調べ、小さな凹凸をサスペンションで吸収します。急斜面では低速時の駆動力を補い、崖の縁では前方の落差を見て滑空に移ります。景物への接触は演出だけに使います。
- `pnpm run test tests/run.test.ts --reporter verbose` で 38 秒間の走行を再現できます。シードは sunset、アクセルは全開、操舵は振幅 0、+0.18、−0.18 の 3 通りで `振幅 × sin(秒数 × 0.85)`。接地率、ジャンプ数、最高速度（m/s）、走行距離（m）を出力します。
- Vitest では地形、実際に描画に渡す頂点とインデックスから計算した接地高、遠景の連続性、物理、入力、記録、画質制御を検証します。GPU でのシェーダー実行、WebView の音声とフレームレートは実機での確認が必要です。
- 初期転送量は、ビルド後の HTML、CSS、エントリー JS をそれぞれ Node.js の `gzipSync` の標準設定で圧縮して合計します。HTTP ヘッダーは含みません。ID 未設定時は LIFF のチャンク自体が生成されません。


## 素材とライセンス

WebGPU 版では [Matsynth の 8b407c5](https://github.com/xirtus/Matsynth/tree/8b407c5f54c63415d3c180255ff3d35b8b10f9b9/src/shaders) から以下の WGSL 関数を抜粋・改変しました。[改変後のソース](public/licenses/matsynth/material.wgsl) は [MPL-2.0](public/licenses/matsynth/LICENSE) で提供します。配布するファイルと、ビルドで読み込むソースは同一です。開始画面の「ライセンス」からも[入手できます](https://fuel-included.proto-jp.workers.dev/licenses/matsynth/)。

- `terrain_micro.wgsl` の `tm_eval_sand` は風によるゆがみと分岐、`tm_aeolian_profile` の風紋を残し、小石の探索を省きました。`tm_vnoise2`、`tm_round_sparkle` などで粒ときらめきを加えます。
- `earth.wgsl` の `earth_site` と `earth_plates` は共通のハッシュを使い、3×3 の探索一度で近い 2 点の距離差から土、塩、岩の割れ目を近似します。
- `tools.wgsl` の `solid_corner`、`solid_noise` と `solid.wgsl` の `solid_stone` は層のうねりをメートル単位に調整し、ノイズの重ね合わせと立体的な粒の探索を減らしました。
- ゲーム側の `src/gpu/terrain.wgsl` の `relief` が色と凹凸を計算し、画面上の微分から描画用の法線を補正します。`models.wgsl` でも岩、石門、岩柱に適用します。`tm_keep` で画素より細かい成分を弱め、画質に応じて約 27〜45 m で細部計算を打ち切ります。頂点高さは変えません。Matsynth の Rust 本体、PBR 全体や地平線処理は使いません。WebGL 2 版のシェーダーは独自実装です。

UI は LINE Seed JP の使用文字だけを太さ別に Google Fonts から最初の描画後に読みます。取得できなければ端末の書体を使います。Material Design Icons（Google、Apache-2.0）は `react-icons/md`（react-icons は MIT）から Vite で使用分の図形データを抽出します。React は実行・インストールしません。ライセンスは `public/licenses/material/` にあります。

「風渡り」は軽量な配信とモバイルでの画面構成の参考に留め、コード、素材、文言を転用していません。

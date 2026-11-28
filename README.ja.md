<div align="center">

![DSH to Figma](https://raw.githubusercontent.com/Duoasa/DSH-to-Figma/main/assets/readme-hero.gif)

# DSH to Figma

**自然言語で Figma のデザインを読み取り、作成・編集。**

[![npm](https://img.shields.io/npm/v/dsh-to-figma)](https://www.npmjs.com/package/dsh-to-figma)
[![MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-native%20plugin-536DFE)](https://github.com/deepseek-ai/deepseek-harness)

[简体中文](README.md) · [English](README.en.md) · **日本語**

[プロンプトでインストール（推奨）](#プロンプトでインストール) · [npm からインストール](#npm-からインストール) · [機能](#機能) · [実機デモ](#実機デモ)

</div>

DeepSeek Harness と Figma を接続。ローカルプラグインを標準経路とし、公式 MCP 接続にも対応します。ローカルモードは公式 Figma MCP の呼び出し枠を消費しません。

Codex など他のエージェントをお使いの方は、[Figmote](https://github.com/Duoasa/Figmote) をご利用ください。

## プロンプトでインストール

**プロンプトでのインストールを推奨します。** DSH にインストールと接続手順の案内を任せられます。次の文章を DSH に送ってください。

```text
DSH to Figma をインストール、または更新してください。
https://github.com/Duoasa/DSH-to-Figma

docs/setup.md に従い、現在のホストの CLI、profile、DSH_HOME を使用してください。
dsh-to-figma@latest をインストールし、既存設定を保持して local モードを使ってください。
figma_setup を実行し、ローカルの manifest.json のパスと Figma への導入手順を案内してください。
導入済みなら同じフォルダーを更新し、Figma プラグインの再実行を案内してください。
最後に figma_status で接続を確認してください。
```

## npm からインストール

**macOS DSH Desktop** ではアプリ同梱の CLI を使用します。

```sh
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" plugin --profile desktop add dsh-to-figma@latest
```

**DSH CLI（web profile）**：

```sh
dsh plugin --profile web add dsh-to-figma@latest
```

公開済みの安定版に固定する場合は `dsh-to-figma@0.4.1` を使います。npm アカウントは不要です。DSH のプラグイン管理コマンドでインストールと有効化を行います。

1. DSH で **DSH to Figma** を有効にし、`figma_setup` で連携プラグインを生成します。
2. Figma Desktop の **Plugins → Development → Import plugin from manifest…** から、返された `manifest.json` を選びます。
3. 対象ファイルでプラグインを実行し、ウィンドウを開いたまま、DSH の `figma_status` で接続を確認します。

更新時も同じインストールコマンドを使い、`figma_setup` を実行してから Figma プラグインを閉じ、再実行します。

## 機能

### 0.5 ローカルベータの追加機能

以下の機能は、0.5 ローカルベータを導入した環境で使えます。上記の npm コマンドでインストールされる公開安定版は 0.4.1 です。

- **スクリーンショットの一括取得と再取得** — Figma で複数のフレームやコンポーネントを選び、パネルで個別にプレビューできます。ノード ID を指定して DSH に複数の PNG を返すこともできます。取得できなかった項目を一覧で確認し、対象を修正してその項目だけ再取得できます。
- **実行中の操作** — キャンバスの読み取り・書き込み、撮影、書き出しの状態を表示します。撮影中は進捗が表示され、チームライブラリの読み取りがタイムアウトすると個別に表示されます。
- **コンポーネントと変数** — `$fig` でレイアウト、コンポーネント、バリアントをまとめて作成できます。インスタンスのスロットに内容を追加し、変数をバインドし、公開済みライブラリのコンポーネント・スタイル・変数をキーで読み込めます。
- **3D とシェーダー** — 対応エディターでは、3 軸の回転、Z 方向の移動、親コンテナの遠近感を設定できます。CSS で表現できるモーショントラックの読み取りや、シェーダーを使ったノードの 1×・2× プレビューにも対応します。
- **Web とコード** — Web ページからインライン SVG や読み取り可能なビットマップを取り込み、ワークスペース内の SwiftUI ビューを索引化し、React コンポーネント用の Code Connect テンプレートをローカルに生成できます。
- **FigJam と Slides** — 対応エディターでは、コネクターを含む FigJam ページの複製、ID を指定したスライドの編集・複製、発表者ノートの更新ができます。

### 安定版 0.4.1 の機能

<table>
<tr>
<td width="50%" valign="top">
<h3>🎨 UI の作成とレイアウト</h3>
<ul>
<li><strong>キャンバスの読み取り</strong>：選択範囲、ページ、レイヤー、テキスト、寸法、レイアウト、スタイル、コンポーネント情報。名前・属性・ページで検索。</li>
<li><strong>UI の作成・編集</strong>：要件からの生成、スクリーンショットの再現、既存 UI からの派生ページ作成、ネイティブノードと JSON シーンの読み込み。</li>
<li><strong>レイアウトと操作</strong>：Auto Layout、固定サイズ・位置、制約、重なり、レイヤーロック、プロトタイプの操作。</li>
<li><strong>フォントとアイコン</strong>：フォント検索、一括解決と代替フォント選択、内蔵ベクターアイコン。</li>
</ul>
</td>
<td width="50%" valign="top">
<h3>🧩 デザインシステムと参照</h3>
<ul>
<li><strong>コンポーネントとデザインシステム</strong>：コンポーネント、セット、バリアント、インスタンス属性とオーバーライド。コンポーネント・スタイル・アクセス可能なチーム変数ライブラリの検索と再利用。</li>
<li><strong>変数とテーマ</strong>：変数作成、モード追加、値・エイリアスの設定、変数のバインド、依存関係とモード情報の読み取り。</li>
<li><strong>デザイン参照</strong>：仕様やアートボードの紐付け・変更・解除。プラグインに名前とサムネイルを表示し、DSH と双方向で変更を同期。</li>
<li><strong>デザイン仕様</strong>：ローカルのビジュアル仕様の抽出・保存・編集。エディターが API を提供する場合、ネイティブ Specs 文書とコメントを読み書き。</li>
</ul>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<h3>🔍 ビジュアル確認と素材</h3>
<ul>
<li><strong>スクリーンショットと参照画像の比較</strong>：必要に応じた画像返却、サイズ指定、並列・重ね合わせ画像、ピクセル・色の差分、主要レイアウト属性の読み取り。</li>
<li><strong>デザイン差分</strong>：スナップショットと基準を保存し、構造・スタイル・内容の変更を比較。</li>
<li><strong>素材の入出力</strong>：画像・SVG の読み込み、画像塗りの置換、PNG・JPG・SVG・PDF の書き出し、元画像の抽出、ノードとファイルの対応付け。</li>
</ul>
</td>
<td width="50%" valign="top">
<h3>🎬 モーションと各種キャンバス</h3>
<ul>
<li><strong>ネイティブモーション</strong>：キーフレーム、文字アニメーション、アニメーションスタイル、タイムラインの編集。モーションの読み取りと一部属性の CSS 変換。</li>
<li><strong>動画出力</strong>：エディターのネイティブ API による MP4・GIF・WebM の書き出し。</li>
<li><strong>FigJam</strong>：ボードの読み取り、編集可能な図形・テキスト・接続線の作成。構造化データと Mermaid フローチャートのサブセットに対応。</li>
<li><strong>Slides</strong>：接続中のプレゼンテーションに、編集可能なスライド、タイトル、本文、テーマレイアウト、ノートを作成。</li>
<li><strong>Shaders</strong>：利用可能な Shader の検索、ファイル内の使用箇所の確認、既存 Shader の読み込みと適用。</li>
</ul>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<h3>🛠️ Web・コード・一括操作</h3>
<ul>
<li><strong>Web ページの読み込み</strong>：ローカルブラウザーでページを取得し、対応する DOM 内容を編集可能なレイヤーへ変換。</li>
<li><strong>デザインからコードへ</strong>：意味情報を含むデザイン構造、CSS、素材の取得。プロジェクトのコンポーネント・Token・アイコン索引と、ローカルのコンポーネント／コード対応付け。</li>
<li><strong>コードレイヤーの読み取り</strong>：既存 Code Layers の公開された外部属性を取得。</li>
<li><strong>スクリプトと一括操作</strong>：キャンバススクリプト、一括編集、ローカルレシピ、段階的タスク、チェックポイントからの再開。</li>
</ul>
</td>
<td width="50%" valign="top">
<h3>🔌 接続とエラー回復</h3>
<ul>
<li><strong>エラー回復</strong>：構造化エラーと修正案、操作状態、書き込みログ、冪等性、対象範囲の確認、失敗した操作が作成した条件適合ノードの削除。</li>
<li><strong>接続とヘルプ</strong>：ペアリング済みプラグインの生成、ファイル選択、再接続、機能照会、実行状態、呼び出し時間、内蔵ガイド。</li>
<li><strong>MCP 接続</strong>：公式デスクトップ・リモート MCP、認証、ツール検出、リソースとプロンプトの取得。</li>
</ul>
</td>
</tr>
</table>

## ドキュメントと貢献

[接続とトラブル対応](docs/setup.md) · [機能の詳細](CAPABILITIES.md) · [変更履歴](CHANGELOG.md) · [問題を報告](https://github.com/Duoasa/DSH-to-Figma/issues)

フィードバックと貢献をいただいた [heeq666](https://github.com/heeq666)、[miztizm](https://github.com/miztizm) に感謝します。

[MIT](LICENSE) · Copyright © 2026 Duoasa.

## 実機デモ

[DSH to Figma 0.4.1 — Figma で UI とモーションを作成（X 長文記事・中国語）↗](https://x.com/double_asa/status/2120059438002561341)

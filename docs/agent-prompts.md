# コーディングエージェントへの指示プロンプト集

各フェーズの開始時に、該当するプロンプトをコーディングエージェントへ渡す。
エージェントはプロジェクトディレクトリ `/home/popos/src/2026-07/CSV Editor/` で起動すること。

**前提**: `docs/requirements.md`（要件定義の正文）を配置してから開始すること。

---

## M0 キックオフ

```
あなたはこのプロジェクトの実装を担当するコーディングエージェントです。
作業ディレクトリは /home/popos/src/2026-07/CSV Editor/ です。

## 最初にやること

1. AGENTS.md を読む。これがあなたの作業規約です
2. docs/ 配下を以下の順で読む
   - requirements.md    要件定義
   - limitations.md     仕様上の制限。要件定義と矛盾する場合はこちらが優先
   - development-plan.md アーキテクチャ決定(ADR)とフェーズ計画
   - backlog.md         今回のスコープ外にした要件
3. docs/requirements.md が存在しない場合は、**何も実装せずにその旨を報告して停止**してください

## 今回のスコープ

development-plan.md 4章の **M0（土台と前提の実測）だけ**を実施します。
M1 以降には手を出さないでください。CSV パーサを書き始めない、グリッドを描き始めない。

## M0 でやること

1. npm プロジェクト初期化。TypeScript / ESLint / vitest / esbuild
2. package.json の contributes.customEditors で .csv と .tsv を関連付ける
3. 何もしない CustomTextEditorProvider を実装し、.csv を開くと Webview に
   「Hello」とファイル名が表示されるところまで
4. src/shared/protocol.ts にホスト↔Webview のメッセージ型の骨格を定義
5. npm run lint / npm test / npm run build が通る状態にする
6. git init と .gitignore

## M0 で必ず実測すること（推測で埋めないこと）

後続フェーズの前提が変わるため、以下は必ず手を動かして確かめてください。

A. VS Code が実際に開けるファイルサイズの上限
   20MB / 50MB / 80MB の CSV を生成し、それぞれ開けるか、
   開けた場合のメモリ使用量と体感を記録する

B. 20万行 × 500列 が現実的か
   同様に生成して確認する

C. @vscode/test-electron が この環境（Flatpak 版 VS Code）で動くか
   動かない場合、結合テストは諦めてユニットテストに寄せる方針へ切り替えてよい

実測結果は docs/limitations.md の L-1 と docs/decisions.md に追記してください。
A の結果が 20MB を下回る場合は、limitations.md L-1 の上限値を実測値に合わせて下げ、
その旨を報告に明記してください。

## 完了条件

- [ ] npm run build でバンドルが生成される
- [ ] VS Code で .csv を開くと自作エディタが起動する
- [ ] npm test が緑
- [ ] 実測 A / B / C の結果が limitations.md と decisions.md に記録されている

## 守ること

- AGENTS.md 1章の不変条件9項目
- 仕様が決まっていない部分を勝手に決めて実装しない。
  些細な選択は docs/decisions.md に記録、仕様に関わる選択は docs/open-questions.md に
  「論点/選択肢/推奨/影響範囲」を書き、推奨案で仮実装して進む
- sudo は使えない環境です。apt install が必要になったら実装を止めて報告してください
- 一時ファイルは /home/popos/scratch/ を使う
- テストが赤い状態でコミットしない。push はしない

## 報告

完了したら以下を報告してください。

1. 完了条件のチェックリストと充足状況（**満たせなかった項目は正直に書く**）
2. 実測 A / B / C の結果と、それが後続フェーズに与える影響
3. docs/open-questions.md に積んだ未解決論点
4. M1 に入る前に私の判断が要る点
```

---

## M1〜M6 継続プロンプト（テンプレート）

`{{PHASE}}` を `M1` 等に置き換えて使う。

```
前フェーズの完了を確認しました。次に進んでください。

作業ディレクトリは /home/popos/src/2026-07/CSV Editor/ です。
AGENTS.md と docs/ 配下（requirements.md / limitations.md / development-plan.md / backlog.md）
を読み直してから着手してください。前フェーズからの申し送りは
docs/decisions.md と docs/open-questions.md にあります。

## 今回のスコープ

development-plan.md 4章の **{{PHASE}} だけ**を実施します。
次フェーズの内容に手を出さないでください。

development-plan.md に書かれた {{PHASE}} の「やること」と「完了条件」に従ってください。
完了条件を1つでも満たせない場合は、そこで止めて報告してください。

## 守ること

- AGENTS.md 1章の不変条件9項目。フェーズ完了時に自己点検して結果を報告に含める
- テスト名の先頭に要件IDを入れる（例: it('CSV-FMT-011: 引用符内のカンマを列区切りとして扱わない')）
- 仕様が決まっていない部分を勝手に決めない（AGENTS.md 3章の手順に従う）
- スコープ外の要件（limitations.md / backlog.md 記載分）を善意で実装し始めない

## 報告

1. 完了条件のチェックリストと充足状況（満たせなかった項目は正直に書く）
2. 不変条件9項目の自己点検結果
3. docs/open-questions.md の未解決論点
4. 次フェーズに入る前に私の判断が要る点
```

---

## 差し戻し用プロンプト

完了報告を受けたが完了条件を満たしていない場合。

```
以下の完了条件が未達です。

{{未達の項目を列挙}}

次フェーズには進まず、これらを満たしてください。
実装が難しい場合は、なぜ難しいのか、代替案は何かを報告してください。
「動いていないものを動いていると報告しない」ことを守ってください。
```

---

## 設計判断の相談を受けたときの返し方

エージェントが `docs/open-questions.md` に論点を積んできた場合、
**その論点だけを切り出して判断を返す**。フェーズ全体を止めない。

```
docs/open-questions.md の「{{見出し}}」について判断します。

決定: {{どうするか}}
理由: {{なぜ}}

open-questions.md の該当項目を「解決済み(日付)」に更新し、
TODO(open-question) コメントを外して本実装に直してください。
その後、中断していた作業を続けてください。
```

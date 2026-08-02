# 実装判断の記録

コーディングエージェントが実装中に自分で下した判断を1件1行〜数行で追記する。
「仕様に関わらない些細な選択」がここ。仕様に関わるものは `open-questions.md` へ。

書式:

```
## YYYY-MM-DD  <見出し>
判断: <何をどう決めたか>
理由: <なぜ>
影響: <どのファイル・どの要件に関わるか>
```

---

## 2026-08-02 M0 前提の実測結果（ファイルサイズ上限・行列制限・test-electron）
判断:
  1. ファイルサイズ上限は limitations.md L-1 の通り 20MB に据え置く。
  2. 20万行 × 500列の一括全展開は非現実的（約1.1GBに達しV8文字列長上限512MB超過およびメモリ圧迫のため）。上限20MB内のサイズ（例: 20万行×10列 または 4,000行×500列）を現実的な実効範囲とする。
  3. @vscode/test-electron は現環境で正常動作することを確認。結合テスト（E2E）を実施する方針を維持する。
理由:
  - 20MB (11.5万行) は 316ms で読み込め、動作が非常に安定している。50MB 超過のファイルは VS Code Extension Host の同期制限（Files above 50MB cannot be synchronized with extensions）でエラーとなり開けない。
  - 20万行 × 500列は 1.1GB であり、V8 の String 長制限 (0x1fffffe8) により fs.readFileSync / TextDocument 上で一括読込不可。
  - @vscode/test-electron が Exit code 0 でテストケースを無事完了した。
影響: limitations.md L-1、結合テスト方針、M5 のサイズガード実装。

## 2026-08-02  WebviewPanel の retainContextWhenHidden: true 採用の判断
判断: `CsvEditorProvider` の `webviewOptions` において `retainContextWhenHidden: true` を設定する。
理由: 
  - 利点: 利用者が別のファイルタブや設定画面に切り替えて戻ってきた際、Webview 内の DOM/Canvas 状態、スクロール位置、セル選択状態、未確定の編集入力が維持され、優れたユーザー体験を提供する。
  - トレードオフ: タブ非表示時も Webview のメモリが保持され続ける。しかし、本拡張では L-1 によりファイルサイズの上限を 20MB に制限しているため、非表示維持に伴うメモリ増加（数十MB程度）は十分許容範囲内と判断した。
影響: `src/editor/CsvEditorProvider.ts`

## 2026-08-02  ラウンドトリップテストにおける構文エラー Fixture の対象外記録
判断: `serializer.test.ts` のラウンドトリップテストにおいて、`hasDiagnostic: true` (引用符未閉鎖などの構文エラーを含む Fixture) はテキスト完全一致アサーションから除外する。
理由: 引用符未閉鎖のデータ (例: `1,"unclosed`) は、パース時に閉じ引用符が補完されてシリアライズ時に `1,"unclosed"` のように構文補正されたテキストに変換されるため、構文エラーのある元テキストとの単純なバイト完全一致比較は原理的に成り立たないため。ただし、パース時の Diagnostic 検出 (`AC-011.test.ts`) にて不正データ検知の検証を実施している。
影響: `test/unit/serializer.test.ts`

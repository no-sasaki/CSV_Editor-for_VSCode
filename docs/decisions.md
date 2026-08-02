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

## 2026-08-02  複数 contentChanges 時の全パースフォールバック
判断: `onDidChangeTextDocument` 内で `e.contentChanges.length !== 1` (複数箇所同時編集・WorkspaceEdit・一括置換等) の場合、1件目のみを `incrementalReparse` すると全文テキストとの間に不整合が生じてセルデータが破損するため、安全側に倒して `parseCsv(fullText)` による全体再パースにフォールバックする方針を採用。M3 一括操作の体感速度を検証した上で、必要に応じて複数差分の順次適用拡張を検討する。
理由: 
  - 差分適用ロジックが現在の実装では「単一のテキスト範囲置換」を前提としており、複数箇所を同時に修正する場合のカーソル位置・データオフセットの再計算が複雑で、不整合によるデータ破壊のリスクが高いため。
  - 20MB 上限内であれば全体再パースのオーバーヘッドは許容範囲内であると判断。
影響: `src/editor/CsvEditorProvider.ts`, `src/csv/parser.ts`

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

## 2026-08-02  ラウンドトリップテストにおける構文エラー Fixture の対象外記録とシリアライザ補正に関する注記
判断: `serializer.test.ts` のラウンドトリップテストにおいて、`hasDiagnostic: true` (引用符未閉鎖などの構文エラーを含む Fixture) はテキスト完全一致アサーションから除外する。
理由: 引用符未閉鎖のデータ (例: `1,"unclosed`) は、パース時に閉じ引用符が補完されてシリアライズ時に `1,"unclosed"` のように構文補正されたテキストに変換されるため、構文エラーのある元テキストとの単純なバイト完全一致比較は原理的に成り立たないため。
重要なリスク・前提要件の明確化:
  - 不正な CSV がシリアライズ時に構文補正される挙動は、シリアライザが不正データを黙って修正するリスクを孕んでいる。
  - 現在この挙動で実害（データ破壊）が発生しないのは、**ADR-2（外科的編集方針）** に基づき、セルの編集時にファイル全体の再シリアライズを行わず、編集セルのソース範囲 `[cell.start, cell.end)` のみテキスト上で局所置換する設計をとっているためである。
  - **M3 以降の編集・保存処理において、全体再シリアライズを行う処理を万一導入した場合、未編集行の不正データが意図せず変化してデータ破壊につながるリスクがある**。このため、必ず ADR-2 の局所テキスト置換を厳守しなければならない。
影響: `test/unit/serializer.test.ts`, `src/csv/serializer.ts`, `src/model/reparse.ts`

## 2026-08-02  moveCols / moveRows の「右へ移動」時の target 調整
判断: UI 側 (Webview 内のヘルパー) で、「指定列/行を右/下へ移動する」機能を提供する際、`targetIndex` を `元のIndex + 2` として渡す（または専用ラッパ `moveColsRight` 等を用意する）仕様とする。
理由: `moveCols` / `moveRows` における `targetIndex` は「その Index の要素の『前』に挿入する」という意味である。そのため、例えば Index `1` の要素を右（Index `2` の位置）へ動かしたい場合、単に `targetIndex: 2` と指定すると「Index `2` の前」＝「Index `1` と `2` の間」＝ 元の位置となり、無操作 (no-op) になってしまうため。
影響: `src/webview/` 内の UI イベントハンドラおよび `src/model/operations/moveCols.ts` / `moveRows.ts` の仕様解釈。

## 2026-08-02 正規表現タイムアウトの防止策に vm.runInContext を使用
判断: `/(a+)+$/` のような破滅的バックトラックによる拡張ホストのフリーズ（CSV-SEC-003）を防止するため、`vm.runInContext` とその `timeout` オプションを利用し、検索・置換対象のセルを一括で検証する仕組み（`executeRegexBatchSafe`）を採用する。
理由: 
  - `RegExp.exec` をそのまま実行するとスレッドをブロックし、VS Code 拡張ホストが完全に停止してしまうため。
  - `worker_threads` を毎回起動するのはオーバーヘッドが大きいが、`vm.runInContext` であれば同期的にタイムアウト付きで安全に評価でき、かつテキストを配列として渡して一括評価することでパフォーマンス低下を数msレベルに抑え込めるため。
影響: `src/search/regexGuard.ts`, `src/search/matcher.ts`, CSV-REPLACE-008

## 2026-08-02 M5 の文字コード・CR 改行の警告経路
判断: ADR-7 に従い、文字コードは生バイトを BOM → 厳密 UTF-8 → CP932 の順で推定し、VS Code が渡すデコード済み本文と正規化比較して差異がある場合だけ Webview の警告バーを表示する。CR 単独改行は生バイトから記録し、`onWillSaveTextDocument` の `waitUntil` 内で保存前の警告を表示する。
理由: CustomTextEditorProvider は保存時のエンコードや CR 単独改行を自前制御できない。推定・通知だけを拡張の責務に留め、復旧と保存は VS Code の標準機能に委譲することで L-2 / L-3 と非改変原則を両立する。
影響: `src/editor/encodingProbe.ts`, `src/editor/CsvEditorProvider.ts`, `src/webview/main.ts`, `src/shared/protocol.ts`

## 2026-08-02 M7-b のクリップボード受信方式とエンコード導線
判断: コピーは Clipboard API を使い、拒否時は画面外の textarea を選択して標準コピーへフォールバックする。貼り付けは Canvas に paste イベントが届かないため、Ctrl/Command+V 時に同 textarea へフォーカスを移し、そこからバブルする paste イベントを受ける。文字コード変更は `showTextDocument(document)` で通常テキストエディタをアクティブにしてから `workbench.action.editor.changeEncoding` を起動する。
理由: Webview の Canvas と `role=gridcell` は編集可能要素ではなく、貼り付けイベントの受信元になれない。エンコード変更もカスタムエディタがアクティブなままでは対象の TextEditor を取得できないため。
影響: `src/webview/main.ts`, `src/webview/clipboard.ts`, `CsvEditorProvider`。Clipboard API の実機権限と Shift_JIS 再オープンは手動確認が必要。

## 2026-08-02 M7-c の範囲貼り付け準備と末尾拡張の集約
判断: 選択範囲への貼り付けデータは Webview の純粋関数で先に矩形化し、単一セル以外ではコピー元の縦横が選択範囲を割り切る場合だけ敷き詰める。割り切れない場合はホストへ貼り付けメッセージを送らず、i18n 済みの可視通知を表示する。`paste` の追加列は行単位、追加行はファイル末尾単位でそれぞれ1つの TextEdit に集約する。
理由: 追加済みの行・列は編集前の Table 投影に存在しないため、ループ中に Table を再照会すると先頭挿入や同一オフセットへの複数挿入が起きる。貼り付け可否を Edit 生成より前に確定すれば、不一致時に本文を全く変更しない原子性も保てる。
影響: `src/webview/clipboard.ts`, `src/webview/main.ts`, `src/model/operations/paste.ts`。CSV-CLIP-004, CSV-CLIP-010, CSV-CLIP-011-4, CSV-CLIP-012, CSV-CLIP-013, CSV-CLIP-015。

## 2026-08-02 M6 の並べ替え・フィルターの適用順
判断: 並べ替えとフィルターは CSV テキストを変更せず、`Table.viewOrder` だけを更新する。両方が有効な場合は「ソート後の表示順をフィルターする」順に適用し、セル編集後の再パースでも同じ設定を再適用する。
理由: ADR-6 の間接参照を守れば非表示行は本文から取り除かれず、CSV-FILTER-004 を構造的に満たせる。編集対象も可視行の viewRowIndex から実データ行へ解決されるため、CSV-FILTER-003 の対象が明確になる。
影響: `src/model/sort.ts`, `src/model/filter.ts`, `src/model/Table.ts`, `src/editor/CsvEditorProvider.ts`

## 2026-08-02 M4-b としての検索・置換 UI 補完
判断: M4 のエンジン層完了後に判明した Webview UI の欠落は、M6 の機能として混在させず、計画書に追加された「M4 UI 層」完了条件を実装・報告上は M4-b として扱う。
理由: 検索・置換は M4 の要件であり、UI の欠落を M6 の完了で覆い隠さないため。1件置換は現在選択中の `MatchResult` を明示的に送信して純粋な `TextEdit` を生成し、同じセル内の他の一致を変更しない。
影響: `src/webview/ui/findReplace.ts`, `src/webview/main.ts`, `src/search/engine.ts`, `src/shared/protocol.ts`, M4 UI 層の完了確認。

## 2026-08-02 M7 の i18n ロケール伝達
判断: 拡張ホストで `vscode.env.language` を `en` / `ja` に正規化し、Webview HTML の `lang` 属性へ埋め込む。ホストと Webview は `src/shared/i18n.ts` の同じ辞書を参照する。
理由: `ready` / `init` メッセージより前に生成される Webview パネルにも、最初の描画から正しい言語を適用できるため。未対応ロケールは既定の英語へフォールバックする。
影響: `src/shared/i18n.ts`, `src/webview/i18n.ts`, `CsvEditorProvider`, Webview の全UI文言、拡張側の警告・通知。

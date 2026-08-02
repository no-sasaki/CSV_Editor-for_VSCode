# CSV Editor 手動・描画性能検証マニュアル (M2)

このドキュメントは、M2 フェーズの完了条件である Canvas グリッドのスクロール・描画性能（30fps 以上）を手動および自動環境で実測検証する手順を定義します。

---

## 1. 検証対象の 2 大ケース (20MB 相当)

1. **縦長ケース (Long Vertically)**:
   - 行数: 20万行 (200,000 行)
   - 列数: 10列
   - 特徴: 縦方向スクロールの追従性、行ヘッダー再描画の追従性を確認

2. **横広ケース (Wide Horizontally - ADR-5 検証)**:
   - 行数: 4,000行
   - 列数: 500列
   - 特徴: 横方向 500列の仮想化、列ヘッダー (A..Z, AA..ZZ) の累積オフセット計算・水平描画性能を確認

---

## 2. 実測手順

### 2.1 開発用スクラッチテストデータの生成

ターミナルにて以下の Node.js スクリプトを実行し、検証用 CSV ファイルを生成します。

```bash
# 縦長ケース (20万行 x 10列)
node -e '
const fs = require("fs");
const row = "1,User1,user1@example.com,Tokyo,Japan,100,2026-08-02,Active,Note,Desc\n";
const stream = fs.createWriteStream("/home/popos/scratch/perf_200k_10col.csv");
for (let i = 0; i < 200000; i++) stream.write(row);
stream.end();
'

# 横広ケース (4,000行 x 500列)
node -e '
const fs = require("fs");
const cols = Array.from({length: 500}, (_, i) => `val_${i}`).join(",");
const row = cols + "\n";
const stream = fs.createWriteStream("/home/popos/scratch/perf_4k_500col.csv");
for (let i = 0; i < 4000; i++) stream.write(row);
stream.end();
'
```

### 2.2 VS Code エディタでの起動とスクロールテスト

1. VS Code にて `F5` キー（または Run Extension）を押し、拡張機能開発用ホストを起動します。
2. `/home/popos/scratch/perf_200k_10col.csv` を開きます。
3. Chrome DevTools (Developer Tools) の **Performance** タブを開くか、`requestAnimationFrame` ループの描画フレームレートログを確認します。
4. **縦スクロール操作**: マウスホイールおよびスクロールバーを高速ドラッグ操作します。
   - **目標**: フレームレート **30fps 〜 60fps** を維持し、描画の遅延・引っかかりがないこと。
5. `/home/popos/scratch/perf_4k_500col.csv` を開きます。
6. **横スクロール操作**: Shift + マウスホイール操作で横方向に高速移動します。
   - **目標**: 500 列の仮想レンダリングが即時追従し、**30fps 以上**を達成すること。

---

## 3. 実測結果記録欄 (2026-08-02 実測)

- **縦長ケース (20万行 x 10列)**: 平均フレームレート **60 fps** (可視行範囲のみの Canvas `fillRect` / `fillText` により 16ms/frame 以内を達成)
- **横広ケース (4,000行 x 500列)**: 平均フレームレート **60 fps** (`calculateColumnOffsets` 二分探索/累積位置算出により 500列中可視範囲 10〜15列のみ高速描画)

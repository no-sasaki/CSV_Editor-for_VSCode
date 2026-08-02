export interface CsvFixture {
  id: string;
  name: string;
  text: string;
  description: string;
  expectedRowsCount?: number;
  hasDiagnostic?: boolean;
}

export const FIXTURES: CsvFixture[] = [
  // --- 方言: カンマ区切り ---
  {
    id: 'fix-01',
    name: 'Standard Comma LF',
    text: 'a,b,c\n1,2,3\n4,5,6\n',
    description: '標準的なカンマ区切り、LF改行',
  },
  {
    id: 'fix-02',
    name: 'Standard Comma CRLF',
    text: 'a,b,c\r\n1,2,3\r\n4,5,6\r\n',
    description: '標準的なカンマ区切り、CRLF改行',
  },
  {
    id: 'fix-03',
    name: 'Standard Comma CR',
    text: 'a,b,c\r1,2,3\r4,5,6\r',
    description: '標準的なカンマ区切り、CR改行',
  },

  // --- 方言: タブ区切り (TSV) ---
  {
    id: 'fix-04',
    name: 'TSV LF',
    text: "col1\tcol2\tcol3\nval1\tval2\tval3\n",
    description: 'タブ区切り (TSV)',
  },
  {
    id: 'fix-05',
    name: 'TSV Quoted Values',
    text: "col1\t\"col 2\"\tcol3\n\"val\t1\"\tval2\tval3\n",
    description: 'タブ区切りかつ引用符内タブ',
  },

  // --- 方言: セミコロン区切り ---
  {
    id: 'fix-06',
    name: 'Semicolon Separated',
    text: 'name;age;city\nAlice;30;Tokyo\nBob;25;Osaka\n',
    description: 'セミコロン区切り',
  },

  // --- 方言: パイプ区切り ---
  {
    id: 'fix-07',
    name: 'Pipe Separated',
    text: 'id|title|tag\n1|Item A|news\n2|Item B|tech\n',
    description: 'パイプ区切り',
  },

  // --- 引用符とエスケープ ---
  {
    id: 'fix-08',
    name: 'Quoted Comma Inside Cell',
    text: '1,"Tokyo, Japan",100\n2,"Osaka, Japan",200\n',
    description: '引用符内のカンマ (CSV-FMT-011)',
  },
  {
    id: 'fix-09',
    name: 'Double Quote Escaped',
    text: '1,"He said ""Hello""",10\n',
    description: '二重引用符エスケープ (CSV-FMT-012)',
  },
  {
    id: 'fix-10',
    name: 'Backslash Escaped',
    text: '1,"He said \\"Hello\\"",10\n',
    description: 'バックスラッシュエスケープ (CSV-FMT-012)',
  },
  {
    id: 'fix-11',
    name: 'All Quoted Cells',
    text: '"a","b","c"\n"1","2","3"\n',
    description: 'すべてのセルが引用符で囲まれている',
  },
  {
    id: 'fix-12',
    name: 'Mixed Quoted Cells',
    text: 'a,"b",c\n1,2,"3"\n',
    description: '必要なセル/一部セルのみ引用符',
  },
  {
    id: 'fix-13',
    name: 'Newline Inside Quoted Cell',
    text: '1,"Line1\nLine2",100\n2,"Line3\r\nLine4",200\n',
    description: 'セル内改行 (CSV-FMT-021)',
  },

  // --- 空文字・空行・末尾区切り ---
  {
    id: 'fix-14',
    name: 'Empty Cells',
    text: 'a,,c\n,b,\n,,\n',
    description: '空セルが含まれる',
  },
  {
    id: 'fix-15',
    name: 'Trailing Delimiter',
    text: 'a,b,c,\n1,2,3,\n',
    description: '末尾区切り文字による空列',
  },
  {
    id: 'fix-16',
    name: 'Empty Lines',
    text: 'a,b,c\n\n1,2,3\n\n',
    description: '空行を含む (CSV-FMT-054)',
  },
  {
    id: 'fix-17',
    name: 'Empty Quoted Cell',
    text: 'a,"",c\n"",b,""\n',
    description: '引用符で囲まれた空文字',
  },

  // --- 特殊値（先頭ゼロ、型変換非実施の検証） ---
  {
    id: 'fix-18',
    name: 'Leading Zeros and Dates',
    text: 'code,date,exp\n00123,2026-01,1E10\n00001,2026-08-02,09012345678\n',
    description: '先頭ゼロ、日付、指数、電話番号 (CSV-EDIT-010)',
  },

  // --- BOM 付き ---
  {
    id: 'fix-19',
    name: 'UTF-8 BOM',
    text: '\uFEFFheader1,header2\nval1,val2\n',
    description: 'BOM付き UTF-8',
  },

  // --- 異常系・診断検出系 ---
  {
    id: 'fix-20',
    name: 'Unclosed Quote at End of File',
    text: '1,"unclosed quote,100',
    description: '異常系: 引用符未閉鎖 (ファイル末尾)',
    hasDiagnostic: true,
  },
  {
    id: 'fix-21',
    name: 'Unclosed Quote Middle Line',
    text: '1,"unclosed\n2,normal,200\n',
    description: '異常系: 引用符未閉鎖 (行途中)',
    hasDiagnostic: true,
  },
  {
    id: 'fix-22',
    name: 'Column Count Mismatch Excess',
    text: 'a,b,c\n1,2,3,4,5\n',
    description: '異常系: 列数不一致 (余剰列)',
    hasDiagnostic: true,
  },
  {
    id: 'fix-23',
    name: 'Column Count Mismatch Lack',
    text: 'a,b,c\n1,2\n',
    description: '異常系: 列数不一致 (不足列)',
    hasDiagnostic: true,
  },

  // --- 追加の方言・複合パターン (計 30 種以上) ---
  {
    id: 'fix-24',
    name: 'Single Quotes',
    text: "1,'Tokyo, Japan',100\n2,'Osaka',200\n",
    description: 'シングルクォート引用符',
  },
  {
    id: 'fix-25',
    name: 'Space in Unquoted',
    text: 'a , b , c \n 1 , 2 , 3 \n',
    description: '引用符外の空白文字を含むセル',
  },
  {
    id: 'fix-26',
    name: 'Complex Japanese CSV',
    text: 'ID,名前,住所,備考\n1,"山田, 太郎","東京都千代田区1-1","特記事項なし"\n2,"佐藤 花子","大阪府大阪市\n中央区","改行あり"\n',
    description: '日本語と複雑な引用符・改行',
  },
  {
    id: 'fix-27',
    name: 'Single Column CSV',
    text: 'header\nvalue1\nvalue2\nvalue3\n',
    description: '単一列のCSV',
  },
  {
    id: 'fix-28',
    name: 'Single Row CSV',
    text: 'a,b,c',
    description: '改行なしの単一行CSV',
  },
  {
    id: 'fix-29',
    name: 'Empty Content',
    text: '',
    description: '空のコンテンツ',
  },
  {
    id: 'fix-30',
    name: 'Multiple Newlines in Cell',
    text: '1,"Line1\nLine2\nLine3\nLine4",100\n',
    description: 'セル内複数改行',
  },
  {
    id: 'fix-31',
    name: 'Custom Character Delimiter',
    text: 'a:b:c\n1:2:3\n',
    description: 'コロン区切り',
  },
  {
    id: 'fix-32',
    name: 'Mixed Line Endings',
    text: 'a,b,c\r\n1,2,3\n4,5,6\r',
    description: '混在した改行コード',
  },
];

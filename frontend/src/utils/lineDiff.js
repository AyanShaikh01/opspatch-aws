export function computeSideBySideDiff(originalText = "", patchedText = "") {
  const leftLines = String(originalText).split(/\r?\n/);
  const rightLines = String(patchedText).split(/\r?\n/);
  const m = leftLines.length;
  const n = rightLines.length;

  // Build LCS DP table
  const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (leftLines[i] === rightLines[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const rows = [];
  let i = 0;
  let j = 0;
  let leftNum = 1;
  let rightNum = 1;

  while (i < m && j < n) {
    if (leftLines[i] === rightLines[j]) {
      rows.push({
        type: "equal",
        leftNum: leftNum++,
        leftText: leftLines[i],
        rightNum: rightNum++,
        rightText: rightLines[j],
      });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      rows.push({
        type: "removed",
        leftNum: leftNum++,
        leftText: leftLines[i],
        rightNum: null,
        rightText: "",
      });
      i++;
    } else {
      rows.push({
        type: "added",
        leftNum: null,
        leftText: "",
        rightNum: rightNum++,
        rightText: rightLines[j],
      });
      j++;
    }
  }

  while (i < m) {
    rows.push({
      type: "removed",
      leftNum: leftNum++,
      leftText: leftLines[i++],
      rightNum: null,
      rightText: "",
    });
  }

  while (j < n) {
    rows.push({
      type: "added",
      leftNum: null,
      leftText: "",
      rightNum: rightNum++,
      rightText: rightLines[j++],
    });
  }

  return rows;
}

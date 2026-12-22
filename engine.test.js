const test = require("node:test"),
  assert = require("node:assert/strict");
const { compare, lines } = require("./engine");
test("empty inputs and line endings", () => {
  assert.deepEqual(compare("", "").stats, [0, 0, 0]);
  assert.deepEqual(compare("", "x\ny").stats, [2, 0, 0]);
  assert.deepEqual(compare("x", "").stats, [0, 1, 0]);
  assert.deepEqual(compare("a\r\nb", "a\nb").stats, [0, 0, 0]);
  assert.deepEqual(compare("a", "a\n").stats, [1, 0, 0]);
});
test("blank lines count as real lines", () => {
  const { groups, stats } = compare("a\n\nb\nc", "a\nb\nd");
  assert.deepEqual(
    groups.map((g) => g.start),
    [
      [1, 1],
      [3, 2],
    ],
  );
  assert.deepEqual(stats, [0, 1, 1]);
});
test("filter case and whitespace independently", () => {
  assert.deepEqual(compare("Hello", "HELLO", { ic: true }).groups, []);
  assert.deepEqual(compare("a b", "a  b", { ws: true }).groups, []);
  assert.deepEqual(compare("a b", "AB", { ws: true, ic: true }).groups, []);
  assert.deepEqual(compare("a b", "AB", { ws: true }).stats, [0, 0, 1]);
});
test("offsets refer to originals", () => {
  assert.deepEqual(
    compare("Hello x", "HELLO    y", { ic: true, ws: true }).groups[0].marks[0],
    [[[6, 7]], [[9, 10]]],
  );
  assert.deepEqual(compare("😀a", "😀b", { char: true }).groups[0].marks[0], [
    [[2, 3]],
    [[2, 3]],
  ]);
});
test("reconstruct both documents with repeated and blank lines", () => {
  for (const a of ["", "a", "b\n\na", "a\na\nb", "\n"])
    for (const b of ["", "a", "a\n\nb", "a\na\na", "\n"]) {
      const result = lines(a);
      for (const g of compare(a, b).groups.reverse())
        result.splice(
          g.start[0],
          g.size[0],
          ...lines(b).slice(g.start[1], g.start[1] + g.size[1]),
        );
      assert.deepEqual(result, lines(b));
    }
});

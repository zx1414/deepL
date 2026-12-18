"""使用临时练习册，永远不读写学习者的作答。运行方式见《开始学习.md》。"""

import ast
import http.client
import json
import tempfile
import threading
import unittest
from pathlib import Path

import app
import course
import evaluator


class CurriculumTests(unittest.TestCase):
    def test_starters_have_only_blanks(self):
        self.assertEqual(len(course.TASKS), 16)
        self.assertEqual(len({t["file"] for t in course.TASKS}), 16)
        for i, task in enumerate(course.TASKS):
            with self.subTest(i=i):
                tree = ast.parse(task["starter"])
                fn = tree.body[-1]
                self.assertEqual(fn.name, task["name"])
                self.assertEqual(len(fn.body), 1)
                self.assertIsInstance(fn.body[0], ast.Return)
                self.assertIsNone(fn.body[0].value.value)
                self.assertEqual(len(task["hints"]), 2)
                r = evaluator.run({"index": i, "code": task["starter"]})
                self.assertFalse(r["ok"])
                self.assertIn("空位", r["message"])

    def test_every_mean_is_reachable_by_the_slider(self):
        for values in course.SAMPLES:
            self.assertEqual(len(values), 6)
            self.assertTrue(all(0 <= x <= 10 for x in values))
            self.assertEqual(10 * sum(values) % len(values), 0)

    def test_independent_worlds(self):
        rows = list(course.records())
        self.assertEqual(len(rows), 644)
        self.assertFalse(set(course.TRAIN) & set(course.VALIDATION))
        self.assertEqual({seed for seed, x, y in rows}, set(course.TRAIN + course.VALIDATION))
        for _, x, y in rows:
            self.assertEqual(len(x), 4)
            self.assertIn(y, (0, 1))
            self.assertIn(x[0], (0., 1.))
            self.assertIn(x[1], (0., 1.))
        self.assertNotIn("ate", course.FEATURES)
        self.assertNotIn("seed", course.FEATURES)
        data = course.data_summary()
        self.assertEqual(sum(w["n"] for w in data["worlds"] if not w["held"]), 388)
        self.assertEqual(sum(w["n"] for w in data["worlds"] if w["held"]), 256)
        self.assertEqual([(g["n"], g["hits"]) for g in data["groups"]], [(83, 5), (305, 173)])

    def test_mistakes_give_specific_feedback(self):
        base = course.TASKS[1]["starter"]
        for attempt, hint, line in [
            ("1 / 0", "分母", 3), ("unknown", "变量", 3), ("(1 + ", "语法", 3),
            ("True", "数字", None), ("1", "实际返回", None), ("print(2)", "return", None),
        ]:
            with self.subTest(attempt=attempt):
                result = evaluator.run({"index": 1, "code": base.replace("None", attempt)})
                self.assertFalse(result["ok"])
                self.assertIn(hint, result["message"])
                self.assertEqual(result.get("line"), line)

    def test_only_trusted_local_exercises_are_expected(self):
        code = course.TASKS[1]["starter"]
        for extra in ["import pathlib\n", "print('stray line')\n"]:
            result = evaluator.run({"index": 1, "code": extra + code})
            self.assertFalse(result["ok"])
            self.assertIn("第 1 行", result["message"])

    def test_subprocess_isolated_output(self):
        state = app.fresh()
        state["items"][0]["code"] = 'def minutes(seconds):\n    print("你好" * 5000)\n    return -1'
        r = app.check(0, state, {})
        self.assertFalse(r["ok"])
        self.assertIn("你好", r["log"])
        self.assertLessEqual(len(r["log"]), 3500)

    def test_runaway_loop_stops(self):
        state = app.fresh()
        state["items"][0]["code"] = 'def minutes(seconds):\n    while True:\n        pass'
        self.assertIn("超时", app.check(0, state, {}, timeout=.35)["message"])


class TemporaryBook(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory(prefix="test-deepL-", dir=Path.cwd())
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.book = app.Workbook(self.root)


class ProgressTests(TemporaryBook):
    def test_round_trip_and_external_changes(self):
        first, rev = self.book.load()
        first.update(current=7, step=1)
        draft = first["items"][7]
        draft.update(code="# 自己的代码\n", note="中文笔记", passed=True, pending=[1], settings={"lr": .23, "steps": 12})
        rev2 = self.book.save(first, rev)
        self.assertNotEqual(rev, rev2)
        second, same_rev = app.Workbook(self.root).load()
        self.assertEqual((first, rev2), (second, same_rev))
        path = self.root / course.TASKS[7]["file"]
        path.write_text("# 从编辑器更新\n", encoding="utf-8-sig")
        with self.assertRaises(app.Conflict):
            self.book.save(first, rev2)
        current = self.book.load()[0]["items"][7]
        self.assertEqual(current["code"], "# 从编辑器更新\n")
        self.assertFalse(current["passed"])
        self.assertEqual(current["note"], "中文笔记")

    def test_existing_code_is_never_replaced_on_start(self):
        path = self.root / course.TASKS[1]["file"]
        path.write_text("# 已有内容", encoding="utf-8")
        app.Workbook(self.root)
        self.assertEqual(path.read_text(encoding="utf-8"), "# 已有内容")

    def test_corruption_backup_then_save(self):
        state, rev = self.book.load()
        state["items"][2]["code"] = "# 不要覆盖"
        self.book.save(state, rev)
        for bad in ("{", '{"items": []}', '{"items": [null], "current": 50, "step": 0}'):
            self.book.file.write_text(bad, encoding="utf-8")
            state, rev = self.book.load()
            self.assertIn("备份", state["notice"])
            self.assertEqual(state["items"][2]["code"], "# 不要覆盖")
            self.book.save(state, rev)
        self.assertEqual(len(list(self.root.glob("进度备份-*.json"))), 3)

    def test_invalid_change_is_rejected_before_writes(self):
        state, rev = self.book.load()
        state["items"][1]["code"] = "bad"
        state["items"][-1]["note"] = "字" * 12001
        with self.assertRaises(ValueError):
            self.book.save(state, rev)
        self.assertEqual(self.book.load()[1], rev)

    def test_retraining_after_a_dependency_changes(self):
        state, rev = self.book.load()
        for i in (13, 14, 15):
            state["items"][i].update(passed=True, run={"line": [.25]})
        self.book.save(state, rev)
        (self.root / course.TASKS[13]["file"]).write_text("# 更新了", encoding="utf-8")
        items = self.book.load()[0]["items"]
        self.assertFalse(items[13]["passed"])
        self.assertTrue(items[14]["passed"])
        self.assertFalse(items[15]["passed"])
        self.assertTrue(all("run" not in items[i] for i in (13, 14, 15)))


class LocalServiceTests(TemporaryBook):
    def setUp(self):
        super().setUp()
        self.server = app.make_server(self.root)
        self.addCleanup(self.server.server_close)
        thread = threading.Thread(target=self.server.serve_forever, args=(.05,), daemon=True)
        thread.start()
        self.addCleanup(self.server.shutdown)
        self.headers = {"X-DeepL": "1", "Content-Type": "application/json",
                        "Origin": "http://" + self.server.host}

    def request(self, path, body=None, *, headers=None, secret=True):
        c = http.client.HTTPConnection(self.server.host, timeout=10)
        try:
            route = (self.server.prefix if secret else "/") + path
            c.request("GET" if body is None else "POST", route, None if body is None else json.dumps(body),
                      headers if headers is not None else self.headers)
            response = c.getresponse()
            return response.status, response.read()
        finally:
            c.close()

    def test_no_file_or_remote_access(self):
        self.assertEqual(self.request("init", secret=False)[0], 404)
        self.assertEqual(self.request("init", headers={"Host": "example.org"})[0], 404)
        for path in ["../app.py", "app.py", "evaluator.py", "data/foraging.csv", "%2e%2e/web/main.js"]:
            self.assertEqual(self.request(path)[0], 404)
        self.assertEqual(self.request("run", {}, headers={})[0], 403)
        self.assertEqual(self.request("save", {}, headers={**self.headers, "Origin": "https://example.org"})[0], 403)

    def test_save_check_and_conflict(self):
        code, payload = self.request("init")
        self.assertEqual(code, 200)
        initial = json.loads(payload)
        state, rev = initial["state"], initial["rev"]
        state["items"][1]["note"] = "第一次尝试"
        status, saved = self.request("save", {"state": state, "rev": rev})
        self.assertEqual(status, 200)
        current = json.loads(saved)["rev"]
        self.assertEqual(self.request("run", {"index": 1, "rev": rev})[0], 409)
        self.assertEqual(self.request("save", {"state": state, "rev": rev})[0], 409)
        self.assertEqual(self.request("run", {"index": -1, "rev": current})[0], 400)
        status, result = self.request("run", {"index": 1, "rev": current})
        self.assertEqual(status, 200)
        self.assertFalse(json.loads(result)["ok"])
        self.assertEqual(self.book.load()[0]["items"][1]["note"], "第一次尝试")


if __name__ == "__main__":
    unittest.main()

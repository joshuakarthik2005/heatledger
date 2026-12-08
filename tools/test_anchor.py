"""Tests for tools/anchor.py. Standard library only; no network and no opentimestamps needed.

    python tools/test_anchor.py
"""
import datetime
import os
import re
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import anchor  # noqa: E402

HEAD = "ab" * 32
WHEN = datetime.datetime(2026, 1, 2, 3, 4, 5, tzinfo=datetime.timezone.utc)


def read(root):
    with open(os.path.join(root, anchor.LOG), "rb") as fh:
        return fh.read()


def write(root, data):
    with open(os.path.join(root, anchor.LOG), "wb") as fh:
        fh.write(data)


class Repo(unittest.TestCase):
    def test_this_repository_log_is_append_only(self):
        # The guard that matters: fails if any earlier line of the published log was ever changed.
        self.assertEqual(anchor.check(anchor.ROOT), [])


class Append(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = self.tmp.name
        self.addCleanup(self.tmp.cleanup)

    def test_appends_one_line_and_keeps_earlier_bytes(self):
        anchor.append_line(self.root, HEAD, 3, "first", WHEN)
        before = read(self.root)
        anchor.append_line(self.root, "cd" * 32, 4, "second", WHEN)
        after = read(self.root)
        self.assertTrue(after.startswith(before))
        self.assertEqual(after[len(before):], ("2026-01-02T03:04:05Z\t%s\t4\tsecond\n" % ("cd" * 32)).encode())
        self.assertNotIn(b"\r", after)

    def test_damaged_log_is_refused(self):
        anchor.append_line(self.root, HEAD, 3, "x", WHEN)
        write(self.root, read(self.root).rstrip(b"\n"))
        with self.assertRaises(RuntimeError):
            anchor.append_line(self.root, HEAD, 3, "y", WHEN)

    def test_input_validation(self):
        self.assertEqual(anchor.clean(" " + HEAD.upper() + " ", "5", ""), (HEAD, 5, "-"))
        for head, length, label in (("abc", 1, ""), (HEAD, 0, ""), (HEAD, "2.5", ""), (HEAD, 1, "a\tb"),
                                    (HEAD, 1, "a\n2026"), (HEAD, 1, "x" * 101)):
            with self.assertRaises(ValueError):
                anchor.clean(head, length, label)

    def test_unreachable_calendars_keep_the_log_line(self):
        with mock.patch.object(anchor, "run_ots", return_value=(False, "connection refused")):
            code = anchor.main(["--root", self.root, "add", "--head", HEAD, "--length", "2"])
        self.assertEqual(code, 0)
        self.assertTrue(re.search(rb"\t" + HEAD.encode() + rb"\t2\t-\n$", read(self.root)))
        self.assertEqual(os.listdir(os.path.join(self.root, "anchors", "proofs")), [])

    def test_bad_input_writes_nothing(self):
        self.assertEqual(anchor.main(["--root", self.root, "add", "--head", "nope", "--length", "2"]), 2)
        self.assertFalse(os.path.exists(os.path.join(self.root, anchor.LOG)))


class History(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.root = self.tmp.name
        self.addCleanup(self.tmp.cleanup)
        self.git("init", "-q")
        self.git("config", "core.autocrlf", "false")
        anchor.append_line(self.root, HEAD, 3, "one", WHEN)
        anchor.append_line(self.root, "cd" * 32, 4, "two", WHEN)
        self.commit()

    def git(self, *args):
        subprocess.run(["git", "-C", self.root, "-c", "user.name=t", "-c", "user.email=t@example.invalid",
                        "-c", "commit.gpgsign=false"] + list(args), check=True, capture_output=True)

    def commit(self):
        self.git("add", "-A")
        self.git("commit", "-q", "-m", "c")

    def test_appending_passes(self):
        anchor.append_line(self.root, "ef" * 32, 5, "three", WHEN)
        self.assertEqual(anchor.check(self.root), [])
        self.commit()
        self.assertEqual(anchor.check(self.root), [])

    def test_uncommitted_edit_of_an_earlier_line_fails(self):
        write(self.root, read(self.root).replace(b"\t3\tone", b"\t9\tone"))
        self.assertTrue(anchor.check(self.root))

    def test_committed_edit_of_an_earlier_line_fails(self):
        write(self.root, read(self.root).replace(b"\t3\tone", b"\t9\tone"))
        self.commit()
        self.assertTrue(anchor.check(self.root))

    def test_removing_a_line_fails_even_after_later_appends(self):
        write(self.root, b"".join(line for line in read(self.root).splitlines(True) if b"\tone" not in line))
        self.commit()
        anchor.append_line(self.root, "ef" * 32, 5, "three", WHEN)
        self.commit()
        self.assertTrue(anchor.check(self.root))

    def test_deleting_the_log_fails(self):
        os.remove(os.path.join(self.root, anchor.LOG))
        self.commit()
        self.assertTrue(anchor.check(self.root))


if __name__ == "__main__":
    unittest.main()

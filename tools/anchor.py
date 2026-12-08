#!/usr/bin/env python3
"""External anchoring of a receipt-chain head hash.

    python tools/anchor.py add --head <64 hex> --length <heats> [--label "text"]
    python tools/anchor.py upgrade     # complete pending OpenTimestamps proofs
    python tools/anchor.py check       # fail if an earlier line of the log was changed

"add" appends one tab-separated line to anchors/anchors.log
    <UTC time>  <head hash>  <chain length>  <label>
and asks the public OpenTimestamps calendars to timestamp anchors/proofs/<head>.txt, a file holding the 64
characters of the head hash. The log is only ever appended to. The label is published: never put a foundry or
person's name in it.

Needs the opentimestamps-client package for the proofs (the "ots" command). Without it, or with the calendars
unreachable, the log line is still written and the script says that no proof was made.
"""
import argparse
import datetime
import os
import re
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOG = "anchors/anchors.log"
HEADER = ("# HeatLedger anchor log. Append-only: existing lines are never edited or removed.\n"
          "# UTC time <TAB> chain head hash <TAB> chain length <TAB> label\n")
OTS_TIMEOUT = 120


def say(message, warning=False):
    prefix = "::warning::" if warning and os.environ.get("GITHUB_ACTIONS") else ("WARNING: " if warning else "")
    print(prefix + message, flush=True)


def clean(head, length, label):
    head = str(head).strip().lower()
    if not re.fullmatch(r"[0-9a-f]{64}", head):
        raise ValueError("head hash must be 64 hexadecimal characters")
    if not re.fullmatch(r"[1-9][0-9]{0,6}", str(length).strip()):
        raise ValueError("chain length must be a whole number above 0")
    label = str(label or "").strip() or "-"
    if len(label) > 100 or not label.isprintable():
        raise ValueError("label must be at most 100 printable characters, with no tabs or line breaks")
    return head, int(str(length).strip()), label


def append_line(root, head, length, label, now=None):
    path = os.path.join(root, LOG)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if not os.path.exists(path):
        with open(path, "wb") as fh:
            fh.write(HEADER.encode())
    now = now or datetime.datetime.now(datetime.timezone.utc)
    line = "%s\t%s\t%d\t%s\n" % (now.strftime("%Y-%m-%dT%H:%M:%SZ"), head, length, label)
    with open(path, "rb") as fh:
        data = fh.read()
    if data and not data.endswith(b"\n"):
        raise RuntimeError(LOG + " does not end with a newline; refusing to append to a damaged log")
    with open(path, "ab") as fh:          # append mode: earlier bytes cannot be rewritten from here
        fh.write(line.encode("utf-8"))
    return line


def run_ots(args):
    """Returns (ok, output). ok is False when ots is missing, fails or times out."""
    exe = shutil.which("ots")
    if not exe:
        return False, "the 'ots' command was not found (pip install opentimestamps-client)"
    try:
        done = subprocess.run([exe] + args, capture_output=True, text=True, timeout=OTS_TIMEOUT)
    except (OSError, subprocess.TimeoutExpired) as err:
        return False, str(err)
    return done.returncode == 0, (done.stdout + done.stderr).strip()


def stamp(root, head, calendars=()):
    folder = os.path.join(root, "anchors", "proofs")
    os.makedirs(folder, exist_ok=True)
    target = os.path.join(folder, head + ".txt")
    proof = target + ".ots"
    if os.path.exists(proof):
        say("A proof for this head hash already exists; it was left as it is.")
        return True
    with open(target, "wb") as fh:
        fh.write(head.encode())
    args = ["stamp"]
    for url in calendars:
        args += ["-c", url]
    if calendars:
        args += ["-m", "1"]          # ots asks for 2 by default, which a single calendar cannot give
    ok, out = run_ots(args + [target])
    if ok and os.path.exists(proof):
        say("OpenTimestamps proof created (pending until a Bitcoin block includes it): anchors/proofs/%s.txt.ots" % head)
        return True
    for leftover in (proof, target):
        if os.path.exists(leftover):
            os.remove(leftover)
    say("No OpenTimestamps proof was made: the public calendars could not be reached or ots failed. "
        "The log line is kept. Run 'add' again later to retry the proof (it adds a second line).", warning=True)
    say(out[-600:])
    return False


def upgrade(root):
    folder = os.path.join(root, "anchors", "proofs")
    names = sorted(n for n in os.listdir(folder) if n.endswith(".ots")) if os.path.isdir(folder) else []
    complete = pending = 0
    for name in names:
        path = os.path.join(folder, name)
        done = lambda: "BitcoinBlockHeaderAttestation" in run_ots(["info", path])[1]
        if not done():
            run_ots(["upgrade", path])          # exits non-zero while still pending
            if os.path.exists(path + ".bak"):
                os.remove(path + ".bak")
        if done():
            complete += 1
        else:
            pending += 1
    say("Proofs: %d with a Bitcoin attestation, %d still pending." % (complete, pending))
    return complete, pending


def git(root, *args):
    return subprocess.run(["git", "-C", root] + list(args), capture_output=True, check=True).stdout


def check(root):
    """Problems found. Every committed version of the log must begin with the version before it, and the
    working file must begin with the last committed one. Needs the full git history."""
    if git(root, "rev-parse", "--is-shallow-repository").strip() == b"true":
        return ["shallow clone: fetch the full history (fetch-depth: 0) before checking"]
    commits = git(root, "log", "--first-parent", "--reverse", "--format=%H", "--", LOG).decode().split()
    problems, previous = [], b""
    for commit in commits:
        try:
            current = git(root, "show", "%s:%s" % (commit, LOG))
        except subprocess.CalledProcessError:
            problems.append("commit %s removed the log" % commit[:7])
            continue
        if not current.startswith(previous):
            problems.append("commit %s changed or removed an earlier line" % commit[:7])
        previous = current
    path = os.path.join(root, LOG)
    working = b""
    if os.path.exists(path):
        with open(path, "rb") as fh:
            working = fh.read()
    if not working.startswith(previous):
        problems.append("the working copy changes or removes a committed line")
    return problems


def main(argv=None):
    p = argparse.ArgumentParser(description="Anchor a receipt-chain head hash.")
    p.add_argument("--root", default=ROOT)
    sub = p.add_subparsers(dest="command", required=True)
    a = sub.add_parser("add")
    a.add_argument("--head", required=True)
    a.add_argument("--length", required=True)
    a.add_argument("--label", default="")
    a.add_argument("--calendar", action="append", default=[], help="calendar URL (default: the public calendars)")
    sub.add_parser("upgrade")
    sub.add_parser("check")
    args = p.parse_args(argv)
    if args.command == "add":
        try:
            head, length, label = clean(args.head, args.length, args.label)
        except ValueError as err:
            say("Not anchored: %s" % err)
            return 2
        say("Appended to %s: %s" % (LOG, append_line(args.root, head, length, label).rstrip("\n")))
        stamp(args.root, head, args.calendar)
        return 0
    if args.command == "upgrade":
        upgrade(args.root)
        return 0
    problems = check(args.root)
    for problem in problems:
        say("Anchor log is not append-only: " + problem)
    if not problems:
        say("Anchor log is append-only.")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())

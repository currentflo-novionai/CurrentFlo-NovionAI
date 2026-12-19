// Novion v32: Python projects that use packages, run for real. Pyodide (CPython 3.12 compiled to WebAssembly) runs in
// Cloudflare's browser: packages come from Pyodide's set (numpy, pandas, pydantic, pytest...) and from PyPI (pure-Python
// wheels), the project's commands run through a small driver (python, python -m, pytest, pip), and the result has the
// same shape as the Wandbox runner's. Projects that use only the standard library still run on Wandbox (faster).
// House rule: no template literals.
const IDX32 = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/";
const ROOT32 = "/home/pyodide/proj";
const DRIVER32 = [
  "import sys, os, io, re, json, time, shlex, runpy, importlib, traceback, contextlib",
  "_NV_ROOT = \"/home/pyodide/proj\"",
  "sys.dont_write_bytecode = True",
  "_NV_CLIP = 20000",
  "_NV_SHELL = (\"echo\", \"ls\", \"cat\", \"pwd\", \"true\", \"false\", \"mkdir\", \"rm\", \"touch\", \"cd\", \"export\")",
  "",
  "",
  "def _nv_clip(s):",
  "    s = str(s or \"\")",
  "    return s if len(s) <= _NV_CLIP else s[: _NV_CLIP // 2] + \"\\n...[cut]...\\n\" + s[-_NV_CLIP // 2:]",
  "",
  "",
  "def _nv_why(e):",
  "    m = ((str(e).strip().splitlines() or [type(e).__name__])[0])[:240]",
  "    if \"pure Python 3 wheel\" in m or \"pure python\" in m.lower():",
  "        return \"it has no pure-Python wheel and is not in Pyodide's package set, so it cannot load here (\" + m + \")\"",
  "    if \"Unsupported content type\" in m or \"404\" in m or \"Not Found\" in m or \"No matching\" in m:",
  "        return \"not found on PyPI under that name (\" + m + \")\"",
  "    return m",
  "",
  "",
  "def _nv_purge():",
  "    for n, m in list(sys.modules.items()):",
  "        f = getattr(m, \"__file__\", None) or \"\"",
  "        if f.startswith(_NV_ROOT + \"/\"):",
  "            sys.modules.pop(n, None)",
  "    importlib.invalidate_caches()",
  "",
  "",
  "@contextlib.contextmanager",
  "def _nv_ctx(out, err, env, argv, stdin_text, path0):",
  "    old_env = dict(os.environ)",
  "    old_argv, old_in, old_path = sys.argv, sys.stdin, list(sys.path)",
  "    os.environ.update(env)",
  "    sys.argv = list(argv)",
  "    sys.stdin = io.StringIO(stdin_text or \"\")",
  "    if path0:",
  "        sys.path.insert(0, path0)",
  "    try:",
  "        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):",
  "            yield",
  "    finally:",
  "        try:",
  "            sys.stdout.flush()",
  "        except Exception:",
  "            pass",
  "        os.environ.clear()",
  "        os.environ.update(old_env)",
  "        sys.argv, sys.stdin = old_argv, old_in",
  "        sys.path[:] = old_path",
  "",
  "",
  "def _nv_exit(e, err):",
  "    c = e.code",
  "    if c is None:",
  "        return 0",
  "    if isinstance(c, bool):",
  "        return int(c)",
  "    if isinstance(c, int):",
  "        return c",
  "    print(c, file=err)",
  "    return 1",
  "",
  "",
  "def _nv_tb(err):",
  "    et, ev, tb = sys.exc_info()",
  "    frames = [f for f in traceback.extract_tb(tb) if \"runpy\" not in (f.filename or \"\") and f.filename != \"<exec>\" and \"_nv_\" not in (f.name or \"\")]",
  "    if frames:",
  "        err.write(\"Traceback (most recent call last):\\n\" + \"\".join(traceback.format_list(frames)))",
  "    err.write(\"\".join(traceback.format_exception_only(et, ev)))",
  "    return 1",
  "",
  "",
  "def _nv_call(fn, out, err, env, argv, stdin_text, path0):",
  "    with _nv_ctx(out, err, env, argv, stdin_text, path0):",
  "        try:",
  "            fn()",
  "            return 0",
  "        except SystemExit as e:",
  "            return _nv_exit(e, err)",
  "        except KeyboardInterrupt:",
  "            return 130",
  "        except BaseException:",
  "            return _nv_tb(err)",
  "",
  "",
  "async def _nv_pip(args, out, err):",
  "    import micropip",
  "    if not args or args[0] in (\"list\", \"freeze\"):",
  "        for name, p in sorted(micropip.list().items()):",
  "            print((name + \"==\" + str(p.version)) if args[:1] == [\"freeze\"] else (name + \" \" + str(p.version)), file=out)",
  "        return 0",
  "    if args[0] != \"install\":",
  "        print(\"pip \" + args[0] + \" is not available here: use pip install, pip list or pip freeze\", file=err)",
  "        return 1",
  "    names, i = [], 1",
  "    while i < len(args):",
  "        a = args[i]",
  "        if a in (\"-r\", \"--requirement\") and i + 1 < len(args):",
  "            try:",
  "                for line in open(args[i + 1], encoding=\"utf-8\"):",
  "                    line = line.split(\"#\", 1)[0].split(\";\", 1)[0].strip()",
  "                    if line and not line.startswith(\"-\"):",
  "                        names.append(line)",
  "            except OSError as e:",
  "                print(\"pip: \" + str(e), file=err)",
  "                return 1",
  "            i += 2",
  "            continue",
  "        if a in (\"-e\", \"--editable\") and i + 1 < len(args):",
  "            i += 2",
  "            continue",
  "        if not a.startswith(\"-\") and a != \".\":",
  "            names.append(a)",
  "        i += 1",
  "    bad = 0",
  "    for n in names:",
  "        try:",
  "            await micropip.install(n)",
  "            print(\"Installed \" + n, file=out)",
  "        except Exception as e:",
  "            bad += 1",
  "            print(\"pip: could not install \" + n + \": \" + _nv_why(e), file=err)",
  "    if not names:",
  "        print(\"Nothing to install.\", file=out)",
  "    return 1 if bad else 0",
  "",
  "",
  "def _nv_shell(prog, args, out, err):",
  "    if prog == \"echo\":",
  "        print(\" \".join(args), file=out)",
  "        return 0",
  "    if prog == \"pwd\":",
  "        print(os.getcwd(), file=out)",
  "        return 0",
  "    if prog == \"true\":",
  "        return 0",
  "    if prog == \"false\":",
  "        return 1",
  "    if prog == \"ls\":",
  "        ps = [a for a in args if not a.startswith(\"-\")] or [\".\"]",
  "        code = 0",
  "        for p in ps:",
  "            if os.path.isdir(p):",
  "                print(\"\\n\".join(sorted(os.listdir(p))), file=out)",
  "            elif os.path.exists(p):",
  "                print(p, file=out)",
  "            else:",
  "                print(\"ls: cannot access '\" + p + \"': No such file or directory\", file=err)",
  "                code = 2",
  "        return code",
  "    if prog == \"cat\":",
  "        code = 0",
  "        for p in args:",
  "            try:",
  "                out.write(open(p, encoding=\"utf-8\", errors=\"replace\").read())",
  "            except OSError as e:",
  "                print(\"cat: \" + p + \": \" + e.strerror, file=err)",
  "                code = 1",
  "        return code",
  "    if prog == \"mkdir\":",
  "        for p in [a for a in args if not a.startswith(\"-\")]:",
  "            os.makedirs(p, exist_ok=True)",
  "        return 0",
  "    if prog == \"touch\":",
  "        for p in args:",
  "            open(p, \"a\").close()",
  "        return 0",
  "    if prog == \"rm\":",
  "        import shutil",
  "        for p in [a for a in args if not a.startswith(\"-\")]:",
  "            if os.path.isdir(p):",
  "                shutil.rmtree(p, ignore_errors=True)",
  "            elif os.path.exists(p):",
  "                os.remove(p)",
  "        return 0",
  "    return 127",
  "",
  "",
  "async def _nv_seg(argv, out, err, stdin_text):",
  "    env = {}",
  "    while argv and re.match(r\"^[A-Za-z_][A-Za-z0-9_]*=\", argv[0]):",
  "        k, v = argv.pop(0).split(\"=\", 1)",
  "        env[k] = v",
  "    if not argv:",
  "        os.environ.update(env)",
  "        return 0",
  "    prog, args = os.path.basename(argv[0]), argv[1:]",
  "    if prog == \"export\":",
  "        for a in args:",
  "            if \"=\" in a:",
  "                k, v = a.split(\"=\", 1)",
  "                os.environ[k] = v",
  "        return 0",
  "    if prog == \"cd\":",
  "        p = os.path.normpath(os.path.join(os.getcwd(), args[0] if args else _NV_ROOT))",
  "        if not os.path.isdir(p):",
  "            print(\"cd: no such directory: \" + (args[0] if args else \"\"), file=err)",
  "            return 1",
  "        os.chdir(p)",
  "        return 0",
  "    if re.match(r\"^(python(3(\\.\\d+)?)?|py)$\", prog):",
  "        while args and args[0] in (\"-u\", \"-B\", \"-I\", \"-E\", \"-s\", \"-S\", \"-O\", \"-OO\", \"-q\", \"-W\", \"-X\", \"-bb\", \"-b\"):",
  "            f = args.pop(0)",
  "            if f in (\"-W\", \"-X\") and args:",
  "                args.pop(0)",
  "        if args[:1] == [\"-m\"] and len(args) > 1:",
  "            return await _nv_module(args[1], args[2:], out, err, env, stdin_text)",
  "        if args[:1] == [\"-c\"] and len(args) > 1:",
  "            src = args[1]",
  "            return _nv_call(lambda: exec(compile(src, \"<string>\", \"exec\"), {\"__name__\": \"__main__\"}), out, err, env, [\"-c\"] + args[2:], stdin_text, os.getcwd())",
  "        if args and args[0] not in (\"-\", \"-i\"):",
  "            p = os.path.join(os.getcwd(), args[0])",
  "            if not os.path.isfile(p):",
  "                print(\"python: can't open file '\" + p + \"': [Errno 2] No such file or directory\", file=err)",
  "                return 2",
  "            return _nv_call(lambda: runpy.run_path(p, run_name=\"__main__\"), out, err, env, [args[0]] + args[1:], stdin_text, os.path.dirname(p))",
  "        src = stdin_text or \"\"",
  "        return _nv_call(lambda: exec(compile(src, \"<stdin>\", \"exec\"), {\"__name__\": \"__main__\"}), out, err, env, [\"-\"], \"\", os.getcwd())",
  "    if prog in (\"pytest\", \"py.test\"):",
  "        return await _nv_module(\"pytest\", args, out, err, env, stdin_text)",
  "    if prog in (\"pip\", \"pip3\"):",
  "        return await _nv_pip(args, out, err)",
  "    if prog in _NV_SHELL:",
  "        return _nv_shell(prog, args, out, err)",
  "    print(prog + \": command not found here. This run is Python with packages (pip install works, real pytest); it has no shell programs, subprocesses, threads or network. Use python, pytest or pip.\", file=err)",
  "    return 127",
  "",
  "",
  "async def _nv_module(mod, rest, out, err, env, stdin_text):",
  "    if mod == \"pip\":",
  "        return await _nv_pip(rest, out, err)",
  "    if mod == \"pytest\":",
  "        try:",
  "            import pytest",
  "        except ImportError:",
  "            try:",
  "                import micropip",
  "                await micropip.install(\"pytest\")",
  "                import pytest",
  "            except Exception:",
  "                print(\"pytest could not be loaded in this run\", file=err)",
  "                return 4",
  "        a = list(rest)",
  "        if not any(x == \"-s\" or x.startswith(\"--capture\") for x in a):",
  "            a = [\"--capture=sys\"] + a",
  "        a = [\"-p\", \"no:cacheprovider\", \"-p\", \"no:faulthandler\", \"--color=no\"] + a",
  "        res = {\"code\": 0}",
  "",
  "        def go():",
  "            res[\"code\"] = int(pytest.main(a))",
  "        c = _nv_call(go, out, err, env, [\"pytest\"] + rest, stdin_text, os.getcwd())",
  "        return res[\"code\"] if c == 0 else c",
  "    return _nv_call(lambda: runpy.run_module(mod, run_name=\"__main__\", alter_sys=True), out, err, env, [mod] + rest, stdin_text, os.getcwd())",
  "",
  "",
  "def _nv_split(cmd):",
  "    lx = shlex.shlex(cmd, posix=True, punctuation_chars=True)",
  "    lx.whitespace_split = True",
  "    segs, cur, op = [], [], None",
  "    for t in lx:",
  "        if t in (\"&&\", \"||\", \";\"):",
  "            segs.append((op, cur))",
  "            cur, op = [], t",
  "        elif t in (\"|\", \"&\", \">\", \">>\", \"<\", \"2>\", \"2>&1\", \"&>\", \"(\", \")\") or (t and set(t) <= set(\"|&<>()\")):",
  "            raise ValueError(\"pipes, redirects and background jobs are not available here\")",
  "        else:",
  "            cur.append(t)",
  "    segs.append((op, cur))",
  "    return [(o, a) for o, a in segs if a or o is None]",
  "",
  "",
  "async def _nv_cmd(cmd, stdin_text):",
  "    out, err = io.StringIO(), io.StringIO()",
  "    t0 = time.time()",
  "    os.chdir(_NV_ROOT)",
  "    _nv_purge()",
  "    try:",
  "        segs = _nv_split(cmd)",
  "    except ValueError as e:",
  "        return {\"cmd\": cmd, \"exit\": 2, \"stdout\": \"\", \"stderr\": str(e) + \". Run each command on its own.\", \"sec\": 0}",
  "    code = 0",
  "    for op, argv in segs:",
  "        if op == \"&&\" and code != 0:",
  "            continue",
  "        if op == \"||\" and code == 0:",
  "            continue",
  "        if not argv:",
  "            continue",
  "        try:",
  "            code = await _nv_seg(list(argv), out, err, stdin_text)",
  "        except BaseException as e:",
  "            err.write(type(e).__name__ + \": \" + str(e) + \"\\n\")",
  "            code = 1",
  "        _nv_purge()",
  "    return {\"cmd\": cmd, \"exit\": int(code), \"stdout\": _nv_clip(out.getvalue()), \"stderr\": _nv_clip(err.getvalue()), \"sec\": round(time.time() - t0, 2)}",
  "",
  "",
  "async def _nv_main(pkgs, cmds, stdin_text, budget):",
  "    t_all = time.time()",
  "    os.makedirs(_NV_ROOT, exist_ok=True)",
  "    os.chdir(_NV_ROOT)",
  "    if _NV_ROOT not in sys.path:",
  "        sys.path.insert(0, _NV_ROOT)",
  "    if os.path.isdir(os.path.join(_NV_ROOT, \"src\")):",
  "        sys.path.insert(1, os.path.join(_NV_ROOT, \"src\"))",
  "    installed, failed = [], []",
  "    import micropip",
  "    for p in list(pkgs):",
  "        try:",
  "            await micropip.install(p)",
  "            installed.append(p)",
  "        except Exception as e:",
  "            failed.append([p, _nv_why(e)])",
  "    results = []",
  "    for c in cmds:",
  "        if time.time() - t_all > budget:",
  "            results.append({\"cmd\": c, \"exit\": None, \"stdout\": \"\", \"stderr\": \"skipped: the run's time limit was reached\", \"sec\": 0})",
  "            continue",
  "        results.append(await _nv_cmd(c, stdin_text))",
  "    try:",
  "        import pytest as _p",
  "        pv = _p.__version__",
  "    except Exception:",
  "        pv = \"\"",
  "    return json.dumps({\"python\": sys.version.split()[0], \"pytest\": pv, \"installed\": installed, \"failed\": failed, \"results\": results})"
].join("\n") + "\n";
const STDLIB32 = new Set([
  "__future__", "_abc", "_aix_support", "_ast", "_asyncio", "_bisect", "_blake2", "_bz2", "_codecs", "_codecs_cn", "_codecs_hk", "_codecs_iso2022",
  "_codecs_jp", "_codecs_kr", "_codecs_tw", "_collections", "_collections_abc", "_compat_pickle", "_compression", "_contextvars", "_crypt", "_csv",
  "_ctypes", "_curses", "_curses_panel", "_datetime", "_dbm", "_decimal", "_elementtree", "_frozen_importlib", "_frozen_importlib_external", "_functools",
  "_gdbm", "_hashlib", "_heapq", "_imp", "_io", "_json", "_locale", "_lsprof", "_lzma", "_markupbase", "_md5", "_msi", "_multibytecodec", "_multiprocessing",
  "_opcode", "_operator", "_osx_support", "_overlapped", "_pickle", "_posixshmem", "_posixsubprocess", "_py_abc", "_pydatetime", "_pydecimal", "_pyio",
  "_pylong", "_queue", "_random", "_scproxy", "_sha1", "_sha2", "_sha3", "_signal", "_sitebuiltins", "_socket", "_sqlite3", "_sre", "_ssl", "_stat",
  "_statistics", "_string", "_strptime", "_struct", "_symtable", "_thread", "_threading_local", "_tkinter", "_tokenize", "_tracemalloc", "_typing",
  "_uuid", "_warnings", "_weakref", "_weakrefset", "_winapi", "_zoneinfo", "abc", "aifc", "antigravity", "argparse", "array", "ast", "asyncio",
  "atexit", "audioop", "base64", "bdb", "binascii", "bisect", "builtins", "bz2", "cProfile", "calendar", "cgi", "cgitb", "chunk", "cmath", "cmd",
  "code", "codecs", "codeop", "collections", "colorsys", "compileall", "concurrent", "configparser", "contextlib", "contextvars", "copy", "copyreg",
  "crypt", "csv", "ctypes", "curses", "dataclasses", "datetime", "dbm", "decimal", "difflib", "dis", "doctest", "email", "encodings", "ensurepip",
  "enum", "errno", "faulthandler", "fcntl", "filecmp", "fileinput", "fnmatch", "fractions", "ftplib", "functools", "gc", "genericpath", "getopt",
  "getpass", "gettext", "glob", "graphlib", "grp", "gzip", "hashlib", "heapq", "hmac", "html", "http", "idlelib", "imaplib", "imghdr", "importlib",
  "inspect", "io", "ipaddress", "itertools", "json", "keyword", "lib2to3", "linecache", "locale", "logging", "lzma", "mailbox", "mailcap", "marshal",
  "math", "mimetypes", "mmap", "modulefinder", "msilib", "msvcrt", "multiprocessing", "netrc", "nis", "nntplib", "nt", "ntpath", "nturl2path", "numbers",
  "opcode", "operator", "optparse", "os", "ossaudiodev", "pathlib", "pdb", "pickle", "pickletools", "pipes", "pkgutil", "platform", "plistlib",
  "poplib", "posix", "posixpath", "pprint", "profile", "pstats", "pty", "pwd", "py_compile", "pyclbr", "pydoc", "pydoc_data", "pyexpat", "queue",
  "quopri", "random", "re", "readline", "reprlib", "resource", "rlcompleter", "runpy", "sched", "secrets", "select", "selectors", "shelve", "shlex",
  "shutil", "signal", "site", "smtplib", "sndhdr", "socket", "socketserver", "spwd", "sqlite3", "sre_compile", "sre_constants", "sre_parse", "ssl",
  "stat", "statistics", "string", "stringprep", "struct", "subprocess", "sunau", "symtable", "sys", "sysconfig", "syslog", "tabnanny", "tarfile",
  "telnetlib", "tempfile", "termios", "textwrap", "this", "threading", "time", "timeit", "tkinter", "token", "tokenize", "tomllib", "trace", "traceback",
  "tracemalloc", "tty", "turtle", "turtledemo", "types", "typing", "unicodedata", "unittest", "urllib", "uu", "uuid", "venv", "warnings", "wave",
  "weakref", "webbrowser", "winreg", "winsound", "wsgiref", "xdrlib", "xml", "xmlrpc", "zipapp", "zipfile", "zipimport", "zlib", "zoneinfo"
]);
// import name -> the name to install (empty: never installed)
const MAP32 = { yaml: "pyyaml", PIL: "pillow", sklearn: "scikit-learn", skimage: "scikit-image", bs4: "beautifulsoup4", dateutil: "python-dateutil", dotenv: "python-dotenv", jwt: "pyjwt", cv2: "opencv-python", docx: "python-docx", pptx: "python-pptx", fpdf: "fpdf2", attr: "attrs", Crypto: "pycryptodome", mpl_toolkits: "matplotlib", serial: "pyserial", OpenSSL: "pyopenssl", jose: "python-jose", multipart: "python-multipart", slugify: "python-slugify", magic: "", google: "", js: "", pyodide: "", micropip: "", pytest: "", _pytest: "", conftest: "", pkg_resources: "", setuptools: "", typing_extensions: "typing-extensions", Levenshtein: "levenshtein", sqlalchemy: "sqlalchemy", flask_sqlalchemy: "flask-sqlalchemy", flask_cors: "flask-cors", flask_login: "flask-login", flask_wtf: "flask-wtf", rich: "rich", dateparser: "dateparser" };
const NORM32 = (s) => String(s || "").toLowerCase().replace(/[-_.]+/g, "-");
const pause32 = (ms) => new Promise((r) => setTimeout(r, ms));

// What a set of project files needs installed: requirements files, pyproject dependencies and third-party imports.
export function pyNeeds32(files, extra) {
  const names = Object.keys(files || {});
  const local = new Set(["tests", "test", "src", "app", "conftest"]);
  for (const p of names) {
    const segs = p.split("/");
    if (segs.length > 1) { local.add(segs[0]); if (segs[0] === "src" && segs.length > 2) local.add(segs[1]); }
    const last = segs[segs.length - 1];
    if (/\.py$/.test(last)) local.add(last.replace(/\.py$/, ""));
  }
  const want = [], seen = new Set();
  const add = (spec, why) => {
    spec = String(spec || "").split(";")[0].trim();
    if (!spec || /^[-.\/]/.test(spec) || /:\/\//.test(spec) || spec.length > 120) return;
    const base = NORM32(spec.split(/[\s<>=!~\[(]/)[0]);
    if (!base || seen.has(base) || base === "python" || base === "pip") return;
    seen.add(base); want.push({ spec: spec, why: why });
  };
  for (const p of (Array.isArray(extra) ? extra : [])) add(p, "asked");
  for (const p of names) {
    const fn = p.split("/").pop();
    if (/^(requirements|requirements[-_.]?(dev|test|tests)|(dev|test)[-_.]?requirements)\.txt$/i.test(fn)) {
      for (const line of String(files[p]).split("\n")) { const l = line.split("#")[0].trim(); if (l && l[0] !== "-") add(l, fn); }
    }
    if (fn === "pyproject.toml") {
      const t = String(files[p]);
      const grab = (block) => { for (const s of String(block || "").match(/"[^"]+"|'[^']+'/g) || []) add(s.slice(1, -1), "pyproject.toml"); };
      const sec = (name) => { const i = t.search(new RegExp("^\\[" + name.replace(/\./g, "\\.") + "\\]\\s*$", "m")); if (i < 0) return ""; const rest = t.slice(i).split("\n").slice(1).join("\n"); const j = rest.search(/^\[/m); return j < 0 ? rest : rest.slice(0, j); };
      const dm = sec("project").match(/^dependencies\s*=\s*\[([\s\S]*?)\]/m); if (dm) grab(dm[1]);
      const g = sec("project.optional-dependencies").match(/^(test|tests|testing|dev)\s*=\s*\[([\s\S]*?)\]/m); if (g) grab(g[2]);
    }
  }
  for (const p of names) {
    if (!/\.py$/.test(p)) continue;
    let inStr = false;
    for (const raw of String(files[p]).split("\n")) {
      const q = (raw.match(/"""|'''/g) || []).length;
      if (inStr) { if (q % 2 === 1) inStr = false; continue; }
      if (q % 2 === 1) { inStr = true; continue; }
      const line = raw.replace(/#.*$/, "");
      let m = line.match(/^\s*from\s+([A-Za-z_]\w*)[\w.]*\s+import\b/);
      const tops = [];
      if (m) tops.push(m[1]);
      else { m = line.match(/^\s*import\s+([A-Za-z_][\w.]*(\s+as\s+\w+)?(\s*,\s*[A-Za-z_][\w.]*(\s+as\s+\w+)?)*)\s*$/); if (m) for (const part of m[1].split(",")) tops.push(part.trim().split(/[\s.]/)[0]); }
      for (const top of tops) {
        if (!top || STDLIB32.has(top) || local.has(top) || top[0] === "_") continue;
        const mapped = Object.prototype.hasOwnProperty.call(MAP32, top) ? MAP32[top] : top.replace(/_/g, "-");
        if (mapped) add(mapped, "import " + top);
      }
    }
  }
  return want.slice(0, 14);
}

// The page script: load Pyodide, write the files, install, run each command through the driver.
export function pyScript32(files, cmds, stdin, pkgs, budgetSec) {
  return "(async () => {\n" +
    "const IDX = " + JSON.stringify(IDX32) + ", ROOT = " + JSON.stringify(ROOT32) + ";\n" +
    "const logs = []; const t0 = Date.now();\n" +
    "const { loadPyodide } = await import(IDX + 'pyodide.mjs');\n" +
    "const py = await loadPyodide({ indexURL: IDX });\n" +
    "py.setStdout({ batched: (s) => logs.push(s) }); py.setStderr({ batched: (s) => logs.push(s) });\n" +
    "const FILES = " + JSON.stringify(files) + ";\n" +
    "for (const k of Object.keys(FILES)) { const p = ROOT + '/' + k; py.FS.mkdirTree(p.slice(0, p.lastIndexOf('/'))); py.FS.writeFile(p, FILES[k]); }\n" +
    "py.FS.mkdirTree(ROOT);\n" +
    "const tl = Date.now(); await py.loadPackage('micropip');\n" +
    "py.globals.set('_NV_PKGS', py.toPy(" + JSON.stringify(pkgs) + ")); py.globals.set('_NV_CMDS', py.toPy(" + JSON.stringify(cmds) + ")); py.globals.set('_NV_STDIN', " + JSON.stringify(String(stdin || "")) + ");\n" +
    "py.runPython(" + JSON.stringify(DRIVER32) + ");\n" +
    "const r = await py.runPythonAsync('await _nv_main(_NV_PKGS, _NV_CMDS, _NV_STDIN, " + Number(budgetSec || 80) + ")');\n" +
    "const j = JSON.parse(String(r)); j.load_ms = tl - t0; j.ms = Date.now() - t0; if (logs.length) j.log = logs.join('\\n').slice(-2000);\n" +
    "return JSON.stringify(j);\n" +
    "})()";
}

// Runs the project in a browser session from openB(). Returns { python, pytest, installed, failed, results } or { error } / { unavailable }.
export async function runPyProject32(files, cmds, stdin, pkgs, openB) {
  let b = null;
  for (let i = 0; i < 3 && !b; i++) {
    try { b = await openB(); }
    catch (e) {
      const m = String(e && e.message || e), w = m.match(/retryAfter=(\d+)/);
      if (i >= 2 || !/429|rate limit/i.test(m)) return { unavailable: m.slice(0, 200) };
      await pause32(Math.min(20, w ? Number(w[1]) + 1 : 10) * 1000);
    }
  }
  try {
    const t = await b.send("Target.createTarget", { url: "about:blank" });
    const at = await b.send("Target.attachToTarget", { targetId: t.targetId, flatten: true });
    const sid = at.sessionId;
    await b.send("Page.navigate", { url: IDX32 + "pyodide.js" }, sid, 25000);
    await pause32(900);
    const r = await b.send("Runtime.evaluate", { expression: pyScript32(files, cmds, stdin, pkgs, 75), returnByValue: true, awaitPromise: true }, sid, 115000);
    if (r && r.exceptionDetails) {
      const d = String((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text || "the Python sandbox failed");
      return { error: d.slice(0, 1500) };
    }
    return JSON.parse(r && r.result ? r.result.value : "{}");
  } catch (e) {
    const m = String(e && e.message || e);
    return { error: /timed out/i.test(m) ? "The run went past the time limit (about 2 minutes) and was stopped. A loop that never ends, or code that waits for input or a network reply, is the usual cause." : m.slice(0, 600) };
  } finally { try { await b.close(); } catch (e) {} }
}

// Turns the driver's answer into run_project's usual result.
export function pyResult32(j, clipFn) {
  const clip = clipFn || ((s, n) => String(s || "").slice(0, n));
  const results = (j.results || []).map((x) => ({ command: x.cmd, exit_code: x.exit, ok: x.exit === 0, stdout: clip(x.stdout || "", 5000) || undefined, stderr: clip(x.stderr || "", 2500) || undefined, seconds: x.sec }));
  const res = { ok: results.length > 0 && results.every((x) => x.ok), runner: "pyodide", results: results, python: j.python || undefined };
  if (j.installed && j.installed.length) res.installed = j.installed;
  if (j.failed && j.failed.length) res.not_installed = j.failed.map((f) => f[0] + ": " + f[1]);
  if (j.pytest) res.test_runner = "real pytest " + j.pytest;
  return res;
}

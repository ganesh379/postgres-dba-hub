import type { CliCommand } from '../types/curriculum';

export type TokenType = 'plain' | 'kw' | 'str' | 'num' | 'com' | 'fn' | 'var' | 'flag' | 'key' | 'meta' | 'bool' | 'cmd';

export interface Token {
  text: string;
  type: TokenType;
}

const SQL_KEYWORDS = new Set(
  `select from where and or not insert into values update set delete create alter drop table index on using with as
  explain analyze verbose buffers wal io costs timing summary format text json begin commit rollback start transaction
  isolation level read committed repeatable serializable lock in mode share exclusive access row for no key skip locked
  nowait vacuum full freeze repack concurrently reindex cluster grant revoke to role user login password valid until
  publication subscription all sequences tables except connection replication slot wait lsn timeout show reset system
  partition of range list hash attach detach default by order group having limit offset join left right inner outer
  cross lateral union distinct case when then else end is null true false primary references unique check constraint
  extension if exists server foreign import schema options database checkpoint returning view materialized refresh
  function returns language plpgsql do declare raise notice perform call procedure trigger execute prepare deallocate
  between like ilike any array interval current_timestamp now count sum avg max min coalesce filter over window desc asc
  cascade restrict owner tablespace storage compression lz4 pglz zstd main external extended plain statistics only
  identity generated always stored cursor fetch next move close listen notify truncate copy stdin stdout header csv
  pause resume reload kill shutdown pools stats clients servers databases mem lists config sync`.split(/\s+/),
);

const BASH_COMMANDS = new Set(
  `psql pg_ctl pg_ctlcluster pg_basebackup pg_dump pg_dumpall pg_restore pg_upgrade pg_rewind pg_checksums pg_controldata
  pg_waldump pg_isready pg_receivewal pg_verifybackup pg_amcheck vacuumdb reindexdb createdb createuser initdb sudo
  systemctl journalctl curl patronictl etcdctl pgbackrest wal-g haproxy pgbouncer pgpool pcp_node_info pcp_attach_node
  echo cat grep tail head ls du df watch export cd mkdir chmod chown openssl kafka-console-consumer kcat promtool
  pmm-admin docker podman dnf firewall-cmd setsebool tee ssh-keygen rm cp kubectl jq awk sed ps top iostat vmstat free time ssh rsync aws numactl`.split(/\s+/),
);

const BOOLS = new Set(['on', 'off', 'true', 'false', 'yes', 'no']);

function pushPlain(out: Token[], text: string) {
  if (!text) return;
  const last = out[out.length - 1];
  if (last && last.type === 'plain') last.text += text;
  else out.push({ text, type: 'plain' });
}

function run(code: string, re: RegExp, classify: (m: RegExpExecArray) => TokenType): Token[] {
  const out: Token[] = [];
  let idx = 0;
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code)) !== null) {
    if (m[0].length === 0) {
      re.lastIndex += 1;
      continue;
    }
    pushPlain(out, code.slice(idx, m.index));
    const type = classify(m);
    if (type === 'plain') pushPlain(out, m[0]);
    else out.push({ text: m[0], type });
    idx = m.index + m[0].length;
  }
  pushPlain(out, code.slice(idx));
  return out;
}

function sql(code: string): Token[] {
  const re = /(--[^\n]*|\/\*[\s\S]*?\*\/)|('(?:[^']|'')*')|("[^"\n]*")|(\\[a-zA-Z+!]+)|(\b\d+(?:\.\d+)?(?:MB|GB|kB|ms|s)?\b)|([A-Za-z_][\w$]*)(?=\s*\()|([A-Za-z_][\w$]*)/g;
  return run(code, re, (m) => {
    if (m[1]) return 'com';
    if (m[2]) return 'str';
    if (m[3]) return 'var';
    if (m[4]) return 'meta';
    if (m[5]) return 'num';
    if (m[6]) return SQL_KEYWORDS.has(m[6].toLowerCase()) ? 'kw' : 'fn';
    if (m[7]) return SQL_KEYWORDS.has(m[7].toLowerCase()) ? 'kw' : 'plain';
    return 'plain';
  });
}

function bash(code: string): Token[] {
  const re = /((?:^|(?<=\s))#[^\n]*)|('[^']*'|"(?:[^"\\]|\\.)*")|(\$\{?[A-Za-z_][\w]*\}?)|((?<=\s|^)--?[A-Za-z][\w-]*)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][\w.-]*)/gm;
  return run(code, re, (m) => {
    if (m[1]) return 'com';
    if (m[2]) return 'str';
    if (m[3]) return 'var';
    if (m[4]) return 'flag';
    if (m[5]) return 'num';
    if (m[6]) return BASH_COMMANDS.has(m[6]) ? 'cmd' : 'plain';
    return 'plain';
  });
}

function conf(code: string): Token[] {
  const re = /(#[^\n]*)|(^[ \t]*[\w.\-[\]]+(?=[ \t]*=))|('[^'\n]*'|"[^"\n]*")|(\b\d+(?:\.\d+)?(?:MB|GB|TB|kB|ms|s|min|h|d)?\b)|([A-Za-z_][\w-]*)/gm;
  return run(code, re, (m) => {
    if (m[1]) return 'com';
    if (m[2]) return 'key';
    if (m[3]) return 'str';
    if (m[4]) return 'num';
    if (m[5]) return BOOLS.has(m[5].toLowerCase()) ? 'bool' : 'plain';
    return 'plain';
  });
}

function yaml(code: string): Token[] {
  const re = /(#[^\n]*)|(^[ \t]*-?[ \t]*[\w.\-/]+(?=:))|('[^'\n]*'|"[^"\n]*")|(\b\d+(?:\.\d+)?(?:MB|GB|kB|ms|s|m|h|d)?\b)|([A-Za-z_][\w-]*)/gm;
  return run(code, re, (m) => {
    if (m[1]) return 'com';
    if (m[2]) return 'key';
    if (m[3]) return 'str';
    if (m[4]) return 'num';
    if (m[5]) return BOOLS.has(m[5].toLowerCase()) ? 'bool' : 'plain';
    return 'plain';
  });
}

export function highlight(code: string, language: CliCommand['language']): Token[] {
  switch (language) {
    case 'sql':
      return sql(code);
    case 'bash':
      return bash(code);
    case 'conf':
      return conf(code);
    case 'yaml':
      return yaml(code);
  }
}

export const TOKEN_CLASSES: Record<TokenType, string> = {
  plain: 'text-slate-700 dark:text-slate-200',
  kw: 'text-sky-700 dark:text-cyan-300 font-semibold',
  str: 'text-emerald-700 dark:text-emerald-300',
  num: 'text-amber-700 dark:text-amber-300',
  com: 'text-slate-400 dark:text-slate-500 italic',
  fn: 'text-violet-700 dark:text-violet-300',
  var: 'text-pink-700 dark:text-pink-300',
  flag: 'text-amber-700 dark:text-amber-200',
  key: 'text-sky-700 dark:text-sky-300',
  meta: 'text-fuchsia-700 dark:text-fuchsia-300 font-semibold',
  bool: 'text-rose-700 dark:text-rose-300',
  cmd: 'text-emerald-700 dark:text-emerald-300 font-semibold',
};

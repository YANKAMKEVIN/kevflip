// Relevé de la machine hôte pendant le parcours Android (émulateur de la CI) : processeur et
// mémoire du processus de l'émulateur (qemu), mémoire libre de l'hôte, toutes les 2 s. Si
// l'émulateur disparaît en cours de route, le bilan dit quand, dans quel état était l'hôte et ce
// que le noyau en a dit (OOM, segfault). Sur un téléphone branché en USB, il n'y a pas d'émulateur
// local : rien n'est relevé.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { clearInterval, setInterval } from 'node:timers';

const releves = [];
let minuteur = null;
let avant = null;
let vu = false;
const t0 = Date.now();

function emulateurs() {
  if (!existsSync('/proc')) return [];
  const pids = [];
  for (const d of readdirSync('/proc')) {
    if (!/^\d+$/.test(d)) continue;
    try {
      if (/qemu-system/.test(readFileSync(`/proc/${d}/comm`, 'utf8'))) pids.push(Number(d));
    } catch {
      /* processus disparu entre-temps */
    }
  }
  return pids;
}

function memoireLibre() {
  try {
    const m = readFileSync('/proc/meminfo', 'utf8').match(/MemAvailable:\s+(\d+)/);
    return m ? Math.round(Number(m[1]) / 1024) : -1;
  } catch {
    return -1;
  }
}

function relever() {
  const s = ((Date.now() - t0) / 1000).toFixed(0).padStart(4);
  const [pid] = emulateurs();
  if (!pid) {
    releves.push(`${s} s  émulateur absent  hôte libre ${memoireLibre()} Mo`);
    avant = null;
    return;
  }
  vu = true;
  try {
    const st = readFileSync(`/proc/${pid}/stat`, 'utf8');
    const f = st.slice(st.lastIndexOf(')') + 2).split(' ');
    const ticks = Number(f[11]) + Number(f[12]);
    const rss = Math.round((Number(f[21]) * 4096) / 1048576);
    const cpu = avant && avant.pid === pid ? Math.round(((ticks - avant.ticks) / 100 / ((Date.now() - avant.t) / 1000)) * 100) : 0;
    avant = { pid, ticks, t: Date.now() };
    releves.push(`${s} s  qemu ${pid} ${String(cpu).padStart(4)} % CPU  ${rss} Mo  hôte libre ${memoireLibre()} Mo`);
  } catch {
    releves.push(`${s} s  qemu ${pid} illisible`);
  }
  if (releves.length > 400) releves.shift();
}

/** Lance le relevé (toutes les 2 s) ; sans effet si aucun émulateur ne tourne sur cette machine. */
export function suivreHote() {
  if (!emulateurs().length) return;
  relever();
  minuteur = setInterval(relever, 2000);
  minuteur.unref();
}

const sortie = (cmd, args) => {
  try {
    return execFileSync(cmd, args, { encoding: 'utf8', timeout: 10000, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    return String(e.stdout || '') + String(e.stderr || '');
  }
};

/**
 * Pile du plantage de l'émulateur lue par gdb dans le vidage mémoire : registres, fil fautif, pile
 * brute symbolisée (le compteur ordinal tombe hors de tout module : on lit les adresses de retour
 * restées sur la pile) et bibliothèques chargées, pour savoir quel composant de l'émulateur a planté.
 */
function pileGdb() {
  const long = (cmd, args, ms) => {
    try {
      return execFileSync(cmd, args, { encoding: 'utf8', timeout: ms, maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) {
      return String(e.stdout || '') + String(e.stderr || '');
    }
  };
  long('sudo', ['-n', 'apt-get', 'install', '-y', '-qq', 'gdb'], 180000);
  const gdb = ['set pagination off', 'info registers rip rsp rbp', 'bt 25', 'x/80ga $rsp', 'thread', 'info threads', 'info sharedlibrary'].map((c) => `-ex '${c}'`).join(' ');
  const sortieGdb = long('sudo', ['-n', 'coredumpctl', 'debug', '--no-pager', `--debugger-arguments=-batch -nx ${gdb}`], 420000);
  const lignes = sortieGdb.split('\n').filter((l) => /^(rip|rsp|rbp)\s|^#\d|^0x[0-9a-f]+.*<|^\[Current thread|^\*\s|^0x[0-9a-f]+\s+0x[0-9a-f]+\s+(Yes|No)|\.so|qemu-system/.test(l.trim()));
  console.log(`      pile de l'émulateur (gdb) : ${lignes.length ? '' : sortieGdb.slice(-600)}`);
  for (const l of lignes.slice(0, 200)) console.log(`      | ${l.trim().slice(0, 220)}`);
}

/** Bilan de l'hôte après un échec : derniers relevés, messages du noyau, rapports de plantage. */
export function bilanHote() {
  if (minuteur) clearInterval(minuteur);
  if (!vu) return;
  relever();
  console.log('      hôte (émulateur et mémoire), relevés toutes les 2 s depuis le début du parcours :');
  for (const l of releves.slice(-90)) console.log(`      | ${l}`);
  const noyau = sortie('sudo', ['-n', 'dmesg', '-T'])
    .split('\n')
    .filter((l) => /oom|killed process|out of memory|segfault|qemu|kvm|general protection|traps:/i.test(l))
    .slice(-15);
  console.log(`      noyau : ${noyau.length ? '' : 'rien sur la mémoire, qemu ou un plantage'}`);
  for (const l of noyau) console.log(`      | ${l.trim()}`);
  // L'émulateur qui disparaît sans un mot : plantage (rapport apport, vidage mémoire) ou arrêt demandé ?
  console.log(`      vidage mémoire de l'hôte : ${readFileSync('/proc/sys/kernel/core_pattern', 'utf8').trim()}`);
  const plantages = [
    ...sortie('ls', ['-la', '/var/crash', '/var/lib/systemd/coredump']).split('\n'),
    ...sortie('sudo', ['-n', 'tail', '-n', '20', '/var/log/apport.log']).split('\n'),
    ...sortie('sudo', ['-n', 'journalctl', '--no-pager', '-o', 'short-precise', '--since', '-15min', '-t', 'systemd-coredump', '-t', 'apport', '-t', 'kernel']).split('\n').filter((l) => /qemu|emulator|core|apport|signal|killed/i.test(l)),
  ].filter((l) => l.trim() && !/^total|\s\.\.?$/.test(l));
  console.log(`      plantages enregistrés par l'hôte : ${plantages.length ? '' : 'aucun'}`);
  for (const l of plantages.slice(-30)) console.log(`      | ${l.trim()}`);
  // Émulateur en train d'être vidé sur disque (plantage) : on attend la fin du vidage (4 min au
  // plus), puis on écrit le signal et la pile du fil qui a planté.
  if (!emulateurs().length && /coredump/.test(readFileSync('/proc/sys/kernel/core_pattern', 'utf8'))) {
    const fin = Date.now() + 240000;
    let info = '';
    while (Date.now() < fin) {
      info = sortie('sudo', ['-n', 'coredumpctl', 'info', '--no-pager']);
      if (/Stack trace|Storage:.*present|Storage:.*zst/.test(info)) break;
      execFileSync('sleep', ['10']);
    }
    const utiles = info.split('\n').filter((l) => /Signal|Executable|Storage|Stack trace|^\s*#\d/.test(l));
    console.log(`      plantage de l'émulateur (coredumpctl) : ${utiles.length ? '' : 'aucun rapport'}`);
    for (const l of utiles.slice(0, 70)) console.log(`      | ${l.trim()}`);
    if (/Storage:.*present/.test(info)) pileGdb();
  }
  const dossier = '/tmp/android-runner';
  if (existsSync(dossier)) {
    const contenu = sortie('find', [dossier, '-maxdepth', '3', '-mmin', '-30', '-type', 'f'])
      .split('\n')
      .filter(Boolean)
      .slice(0, 20);
    console.log(`      fichiers récents de l'émulateur (${dossier}) : ${contenu.length ? '' : 'aucun'}`);
    for (const l of contenu) console.log(`      | ${l}`);
  }
}

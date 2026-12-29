import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  HelpCircle,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { MSFS_BRIDGE_BAT, MSFS_BRIDGE_PYTHON } from '../utils/pcBridgeScript';
import { useLanguage } from '../i18n/LanguageContext';

const STORAGE_KEY = 'tbm850_setup_tutorial_done_v1';

interface SetupTutorialProps {
  onDownload: (filename: string, content: string) => void;
  onFocusIp?: () => void;
}

interface StepDef {
  id: string;
  number: number;
  title: string;
  duration: string;
  whereType: 'pc' | 'tablet' | 'both';
  whereLabel: string;
}

function loadDoneSteps(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

export const SetupTutorial: React.FC<SetupTutorialProps> = ({ onDownload, onFocusIp }) => {
  const { tr } = useLanguage();

  const steps: StepDef[] = useMemo(
    () => [
      {
        id: 'mobiflight',
        number: 1,
        title: tr('Installer le module MobiFlight (gratuit)', 'Install MobiFlight WASM module (free)'),
        duration: '1 min',
        whereType: 'pc',
        whereLabel: tr('SUR LE PC WINDOWS', 'ON WINDOWS PC'),
      },
      {
        id: 'python',
        number: 2,
        title: tr('Installer Python sur le PC', 'Install Python on PC'),
        duration: '1 min',
        whereType: 'pc',
        whereLabel: tr('SUR LE PC WINDOWS', 'ON WINDOWS PC'),
      },
      {
        id: 'files',
        number: 3,
        title: tr('Placer les 2 fichiers du pont v3.12 sur le PC', 'Place both v3.12 bridge files on PC'),
        duration: '30 sec',
        whereType: 'pc',
        whereLabel: tr('SUR LE PC WINDOWS', 'ON WINDOWS PC'),
      },
      {
        id: 'launch',
        number: 4,
        title: tr('Lancer MSFS 2024 et Lancer_Bridge_TBM850.bat', 'Launch MSFS 2024 and Lancer_Bridge_TBM850.bat'),
        duration: '1 min',
        whereType: 'pc',
        whereLabel: tr('SUR LE PC WINDOWS', 'ON WINDOWS PC'),
      },
      {
        id: 'connect',
        number: 5,
        title: tr('Autoriser le certificat et connecter la tablette', 'Allow certificate and connect tablet'),
        duration: '30 sec',
        whereType: 'tablet',
        whereLabel: tr('SUR LA TABLETTE ANDROID', 'ON ANDROID TABLET'),
      },
      {
        id: 'pwa',
        number: 6,
        title: tr('Installer l’app sur l’écran d’accueil Android', 'Install app on Android home screen'),
        duration: '30 sec',
        whereType: 'tablet',
        whereLabel: tr('SUR LA TABLETTE ANDROID', 'ON ANDROID TABLET'),
      },
    ],
    [tr],
  );

  const [doneSteps, setDoneSteps] = useState<Record<string, boolean>>(loadDoneSteps);
  const [expanded, setExpanded] = useState<boolean>(true);
  const [openStep, setOpenStep] = useState<string>(() => {
    const saved = loadDoneSteps();
    const firstPending = ['mobiflight', 'python', 'files', 'launch', 'connect', 'pwa'].find(
      (id) => !saved[id],
    );
    return firstPending || 'mobiflight';
  });
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState<boolean>(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(doneSteps));
    } catch {
      // ignore storage quota errors
    }
  }, [doneSteps]);

  const completedCount = steps.filter((s) => doneSteps[s.id]).length;
  const allDone = completedCount === steps.length;
  const progressPct = Math.round((completedCount / steps.length) * 100);

  const toggleDone = (id: string) => {
    setDoneSteps((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      if (next[id]) {
        const nextPending = steps.find((s) => !next[s.id]);
        if (nextPending) setOpenStep(nextPending.id);
      }
      return next;
    });
  };

  const resetProgress = () => {
    setDoneSteps({});
    setOpenStep(steps[0].id);
  };

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <section className="rounded-2xl border border-amber-500/30 bg-[#151A22] overflow-hidden">
      {/* Header / Accordion Toggle */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full p-3.5 sm:p-4 flex items-center justify-between gap-3 text-left hover:bg-[#19202A] transition-colors"
        aria-expanded={expanded}
      >
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0 mt-0.5">
            <BookOpen className="w-4 h-4 text-amber-400" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-semibold text-slate-100 leading-tight">
              {tr('Tutoriel d’installation facile (débutant)', 'Easy Setup Tutorial (Beginner)')}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {allDone
                ? tr('Bravo, tout est prêt pour voler sur le TBM 850 !', 'Great job, everything is ready to fly the TBM 850!')
                : tr(
                    '6 étapes simples (~5 minutes), aucune compétence en informatique requise.',
                    '6 simple steps (~5 minutes), no technical background required.',
                  )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span
            className={`font-mono-avionics text-xs font-bold ${
              allDone ? 'text-emerald-400' : 'text-amber-400'
            }`}
          >
            {completedCount}/{steps.length}
          </span>
          {expanded ? (
            <ChevronDown className="w-4 h-4 text-slate-400" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-400" />
          )}
        </div>
      </button>

      {/* Progress Bar */}
      <div className="h-1 bg-[#0C0F14] w-full">
        <div
          className={`h-full transition-all duration-300 ${
            allDone ? 'bg-emerald-400' : 'bg-amber-400'
          }`}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {expanded && (
        <div className="p-3.5 sm:p-4 space-y-3 border-t border-slate-800/80">
          {/* Quick checklist */}
          <div className="rounded-xl border border-slate-800 bg-[#0C0F14] p-3 text-xs text-slate-300 space-y-1.5">
            <div className="font-semibold text-slate-200">
              {tr('Avant de commencer, il vous faut :', 'Before you start, you need:')}
            </div>
            <ul className="space-y-1 text-slate-400">
              <li>
                • {tr('Un PC Windows avec ', 'A Windows PC running ')}
                <span className="text-slate-200">MSFS 2024</span> {tr('et le ', 'and the ')}
                <span className="text-slate-200">Black Square TBM 850</span>.
              </li>
              <li>
                • {tr('Cette tablette/téléphone connectée au ', 'This tablet/phone connected to the ')}
                <span className="text-slate-200">{tr('même réseau Wi-Fi', 'same Wi-Fi network')}</span>{' '}
                {tr('que le PC (pas en 4G/5G).', 'as the PC (not 4G/5G).')}
              </li>
            </ul>
          </div>

          {/* Steps */}
          <ol className="space-y-2">
            {steps.map((step) => {
              const isDone = Boolean(doneSteps[step.id]);
              const isOpen = openStep === step.id;

              return (
                <li
                  key={step.id}
                  className={`rounded-xl border transition-colors ${
                    isDone
                      ? 'border-emerald-500/35 bg-emerald-500/5'
                      : isOpen
                        ? 'border-amber-500/40 bg-[#19202A]'
                        : 'border-slate-800 bg-[#11161D]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 p-2.5 sm:p-3">
                    {/* Done checkbox */}
                    <button
                      type="button"
                      onClick={() => toggleDone(step.id)}
                      aria-label={tr(
                        `Marquer l'étape ${step.number} comme ${isDone ? 'à faire' : 'terminée'}`,
                        `Mark step ${step.number} as ${isDone ? 'to do' : 'done'}`,
                      )}
                      aria-pressed={isDone}
                      className={`cockpit-key w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                        isDone
                          ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                          : 'bg-[#0C0F14] border-slate-700 text-transparent hover:border-amber-400'
                      }`}
                    >
                      <Check className="w-4 h-4 stroke-[3]" />
                    </button>

                    {/* Title toggle */}
                    <button
                      type="button"
                      onClick={() => setOpenStep(isOpen ? '' : step.id)}
                      className="flex-1 min-w-0 text-left flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-mono-avionics font-bold border ${
                              step.whereType === 'pc'
                                ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                                : step.whereType === 'tablet'
                                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                  : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            }`}
                          >
                            {step.whereLabel}
                          </span>
                          <span className="text-[11px] text-slate-400 font-mono-avionics">
                            · {step.duration}
                          </span>
                        </div>
                        <div
                          className={`text-sm font-semibold leading-snug ${
                            isDone ? 'text-emerald-200 line-through decoration-emerald-500/50' : 'text-slate-100'
                          }`}
                        >
                          {step.number}. {step.title}
                        </div>
                      </div>
                      {isOpen ? (
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                    </button>
                  </div>

                  {isOpen && (
                    <div className="px-3 pb-3.5 pt-1 pl-12 space-y-2.5 text-xs text-slate-300 leading-relaxed border-t border-slate-800/60">
                      {step.id === 'mobiflight' && (
                        <>
                          <p>
                            {tr(
                              'Le TBM 850 de Black Square utilise des commandes spéciales. Ce petit module gratuit permet au PC de les comprendre.',
                              'The Black Square TBM 850 uses custom LVAR/HVAR events. This small free module lets the PC read and trigger them.',
                            )}
                          </p>
                          <ol className="space-y-1 list-decimal list-inside text-slate-300">
                            <li>
                              {tr('Ouvrez ', 'Open ')}{' '}
                              <a
                                href="https://www.mobiflight.com"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-sky-300 underline inline-flex items-center gap-1"
                              >
                                mobiflight.com
                                <ExternalLink className="w-3 h-3" />
                              </a>{' '}
                              {tr('et téléchargez ', 'and download ')}
                              <strong className="text-slate-100">MobiFlight Connector</strong>.
                            </li>
                            <li>
                              {tr(
                                'Lancez-le une fois (sans avoir besoin de créer de compte).',
                                'Launch it once (no account required).',
                              )}
                            </li>
                            <li>
                              {tr('Dans le menu du haut, cliquez sur ', 'In the top menu, click ')}
                              <strong className="text-slate-100">Extras</strong> {tr('puis ', 'then ')}{' '}
                              <strong className="text-slate-100">Install WASM Module</strong>.
                            </li>
                            <li>
                              {tr('Si vous avez déjà le dossier ', 'If you already have the ')}
                              <span className="font-mono-avionics text-slate-200">mobiflight-event-module</span>{' '}
                              {tr('dans le dossier ', 'folder inside MSFS 2024’s ')}
                              <span className="font-mono-avionics text-slate-200">Community</span>{' '}
                              {tr('de MSFS 2024, cette étape est déjà faite !', 'folder, this step is already done!')}
                            </li>
                          </ol>
                        </>
                      )}

                      {step.id === 'python' && (
                        <>
                          <p>
                            {tr(
                              'Python est le programme gratuit qui permet au pont PC de fonctionner.',
                              'Python is the free runtime that powers the PC bridge.',
                            )}
                          </p>
                          <ol className="space-y-1 list-decimal list-inside text-slate-300">
                            <li>
                              {tr('Allez sur ', 'Go to ')}{' '}
                              <a
                                href="https://www.python.org/downloads/"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-sky-300 underline inline-flex items-center gap-1"
                              >
                                python.org/downloads
                                <ExternalLink className="w-3 h-3" />
                              </a>{' '}
                              {tr('et cliquez sur le bouton jaune ', 'and click the yellow ')}
                              <strong className="text-slate-100">Download Python</strong>
                              {tr('.', ' button.')}
                            </li>
                            <li>{tr('Ouvrez le fichier téléchargé.', 'Run the downloaded installer.')}</li>
                          </ol>
                          <div className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-2.5 flex items-start gap-2 text-amber-100">
                            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                            <span>
                              <strong>{tr('Très important :', 'Very important:')}</strong>{' '}
                              {tr('tout en bas de la première fenêtre, cochez la case ', 'at the bottom of the first window, check ')}{' '}
                              <strong className="underline">« Add Python to PATH »</strong>{' '}
                              {tr('avant de cliquer sur ', 'before clicking ')}
                              <strong>Install Now</strong>.
                            </span>
                          </div>
                          <div className="rounded-lg border border-slate-800 bg-[#0C0F14] p-2.5 flex items-center justify-between gap-2">
                            <div>
                              <div className="text-[10px] text-slate-400 mb-0.5">
                                {tr('Pour vérifier (menu Démarrer → cmd) :', 'To verify (Start menu → cmd):')}
                              </div>
                              <code className="font-mono-avionics text-[11px] text-slate-200">python --version</code>
                            </div>
                            <button
                              type="button"
                              onClick={() => copyText('py-ver', 'python --version')}
                              className="cockpit-key inline-flex items-center gap-1 text-[11px] text-sky-300 px-2.5 min-h-[34px] rounded-lg border border-slate-700 bg-[#151A22] shrink-0"
                            >
                              {copiedId === 'py-ver' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                              <span>{copiedId === 'py-ver' ? tr('Copié', 'Copied') : tr('Copier', 'Copy')}</span>
                            </button>
                          </div>
                        </>
                      )}

                      {step.id === 'files' && (
                        <>
                          <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1.5 text-[11px] text-sky-200">
                            <strong>{tr('Où faire cette étape :', 'Where to do this:')}</strong>{' '}
                            {tr('sur votre ', 'on your ')}
                            <strong>{tr('PC Windows', 'Windows PC')}</strong>{' '}
                            {tr('uniquement (inutile de télécharger ces fichiers sur la tablette).', 'only (no need to download these files on the tablet).')}
                          </div>
                          <ol className="space-y-1 list-decimal list-inside text-slate-300">
                            <li>
                              {tr('Sur le PC, créez un dossier simple (ex. ', 'On PC, create a simple folder (e.g. ')}
                              <span className="font-mono-avionics text-slate-100">{tr('Bureau\\ARC TBM850', 'Desktop\\ARC TBM850')}</span>).
                            </li>
                            <li>
                              {tr('Ouvrez cette page sur le PC et téléchargez les ', 'Open this page on the PC and download both ')}
                              <strong className="text-slate-100">{tr('2 fichiers v3.12', 'v3.12 files')}</strong>{' '}
                              {tr('dans ce même dossier :', 'into that same folder:')}
                            </li>
                          </ol>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
                            <button
                              type="button"
                              onClick={() => onDownload('tbm850_bridge.py', MSFS_BRIDGE_PYTHON)}
                              className="cockpit-key min-h-[44px] rounded-lg border border-slate-700 bg-[#11161D] px-3 flex items-center justify-center gap-2 text-xs font-semibold text-slate-100 hover:bg-slate-800"
                            >
                              <Download className="w-4 h-4 text-sky-400 shrink-0" />
                              <span>tbm850_bridge.py (PC)</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDownload('Lancer_Bridge_TBM850.bat', MSFS_BRIDGE_BAT)}
                              className="cockpit-key min-h-[44px] rounded-lg border border-slate-700 bg-[#11161D] px-3 flex items-center justify-center gap-2 text-xs font-semibold text-slate-100 hover:bg-slate-800"
                            >
                              <Download className="w-4 h-4 text-amber-400 shrink-0" />
                              <span>Lancer_Bridge_TBM850.bat (PC)</span>
                            </button>
                          </div>
                          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 flex items-start gap-2 text-[11px] text-emerald-100 leading-snug">
                            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                            <span>
                              <strong>{tr('Fichiers 100 % lisibles (aucun .exe) :', '100% readable files (no .exe):')}</strong>{' '}
                              {tr(
                                'ouvrez-les avec le Bloc-notes si vous voulez tout vérifier. Rien ne sort de votre Wi-Fi local et vous pouvez aussi lancer « python tbm850_bridge.py » à la main sans droits admin.',
                                'open them in Notepad anytime to inspect the code. Nothing leaves your local Wi-Fi, and you can also run "python tbm850_bridge.py" manually without admin rights.',
                              )}
                            </span>
                          </div>
                        </>
                      )}

                      {step.id === 'launch' && (
                        <>
                          <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1.5 text-[11px] text-sky-200">
                            <strong>{tr('Où faire cette étape :', 'Where to do this:')}</strong>{' '}
                            {tr('sur votre ', 'on your ')}
                            <strong>{tr('PC Windows', 'Windows PC')}</strong>.
                          </div>
                          <ol className="space-y-1.5 list-decimal list-inside text-slate-300">
                            <li>
                              {tr('Démarrez ', 'Start ')}
                              <strong className="text-slate-100">MSFS 2024</strong>{' '}
                              {tr('et chargez un vol avec le ', 'and load a flight in the ')}
                              <strong className="text-slate-100">Black Square TBM 850</strong>{' '}
                              {tr('(parking ou en vol).', '(cold & dark or airborne).')}
                            </li>
                            <li>
                              {tr('Sur le PC, ouvrez votre dossier ', 'On PC, open your ')}
                              <span className="font-mono-avionics text-slate-100">ARC TBM850</span>{' '}
                              {tr('et double-cliquez sur ', 'folder and double-click ')}
                              <strong className="text-amber-300">Lancer_Bridge_TBM850.bat</strong>.
                            </li>
                            <li>
                              {tr('Si Windows demande l’autorisation administrateur pour ouvrir les ports ', 'If Windows asks for administrator permission to open ports ')}
                              <span className="font-mono-avionics text-slate-100">8765 / 8766</span>{' '}
                              {tr('dans le Pare-feu, cliquez sur ', 'in Firewall, click ')}
                              <strong className="text-slate-100">{tr('Oui', 'Yes')}</strong>.
                            </li>
                            <li>
                              {tr('Attendez que la fenêtre noire affiche :', 'Wait until the console window prints:')}
                              <div className="mt-1.5 rounded-lg border border-emerald-500/30 bg-[#0C0F14] px-2.5 py-1.5 font-mono-avionics text-[11px] text-emerald-300">
                                [SimConnect] Connecte a MSFS 2024 !<br />
                                IP a saisir sur la tablette : 192.168.0.100
                              </div>
                            </li>
                          </ol>
                          <p className="text-[11px] text-slate-400">
                            {tr(
                              'Laissez cette fenêtre noire ouverte sur le PC pendant tout le vol (et ne lancez pas 2 fenêtres en même temps).',
                              'Keep this console window open on the PC for the entire flight (and do not launch two instances at once).',
                            )}
                          </p>
                        </>
                      )}

                      {step.id === 'connect' && (
                        <>
                          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-200">
                            <strong>{tr('Où faire cette étape :', 'Where to do this:')}</strong>{' '}
                            {tr('sur votre ', 'on your ')}
                            <strong>{tr('tablette Android', 'Android tablet')}</strong>{' '}
                            {tr(
                              '(dans Chrome ou l’icône ARC, sur le même Wi-Fi que le PC — coupez 4G/5G et VPN).',
                              '(in Chrome or the ARC app icon, on the same Wi-Fi as the PC — disable mobile data and VPN).',
                            )}
                          </div>
                          <ol className="space-y-1.5 list-decimal list-inside text-slate-300">
                            <li>
                              {tr('Dans l’onglet ', 'In the ')}
                              <strong className="text-slate-100">{tr('Connexion & App', 'Connection & App')}</strong>{' '}
                              {tr('saisissez l’IP affichée dans la fenêtre noire du PC (ex. ', 'tab, enter the IP shown in the PC console (e.g. ')}
                              <span className="font-mono-avionics text-slate-100">192.168.0.100</span>), mode{' '}
                              <strong className="text-emerald-300">wss://</strong> port <span className="font-mono-avionics text-slate-100">8765</span>.
                            </li>
                            <li>
                              <strong>{tr('1re fois uniquement :', 'First time only:')}</strong>{' '}
                              {tr('appuyez sur ', 'tap ')}
                              <strong className="text-emerald-300">{tr('Autoriser certificat', 'Allow certificate')}</strong> (
                              <span className="font-mono-avionics text-amber-300">https://IP_PC:8765</span>) →{' '}
                              <em>{tr('Paramètres avancés → Continuer', 'Advanced → Proceed')}</em>,{' '}
                              {tr('puis revenez sur l’onglet ARC.', 'then return to the ARC tab.')}
                            </li>
                            <li>
                              {tr('Appuyez sur ', 'Tap ')}
                              <strong className="text-amber-300">{tr('Connecter au TBM 850', 'Connect to TBM 850')}</strong>{' '}
                              {tr(': le voyant en haut passe au ', ': the top indicator turns ')}
                              <strong className="text-emerald-400">{tr('vert (PC Connecté)', 'green (PC Connected)')}</strong>.
                            </li>
                            <li>
                              <strong>
                                {tr('Si Chrome refuse encore ', 'If Chrome still rejects ')}
                                <span className="font-mono-avionics">wss://</span> :
                              </strong>{' '}
                              {tr('fermez et rouvrez Chrome/l’icône ARC, OU passez sur ', 'force-close and reopen Chrome/ARC, OR switch to ')}
                              <strong className="text-amber-300">{tr('ws:// (port 8766)', 'ws:// (port 8766)')}</strong>{' '}
                              {tr('après avoir activé ', 'after enabling ')}
                              <em>{tr('Paramètres du site → Contenu non sécurisé → Autoriser', 'Site settings → Insecure content → Allow')}</em>{' '}
                              {tr('dans Chrome.', 'in Chrome.')}
                            </li>
                          </ol>
                          {onFocusIp && (
                            <button
                              type="button"
                              onClick={onFocusIp}
                              className="cockpit-key inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 min-h-[38px] text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
                            >
                              {tr('Aller saisir l’IP sur la tablette', 'Jump to IP input on tablet')}
                            </button>
                          )}
                        </>
                      )}

                      {step.id === 'pwa' && (
                        <>
                          <p>
                            {tr(
                              'Pour un confort identique à une vraie tablette de cockpit (plein écran, sans barre d’adresse) :',
                              'For a real cockpit EFB feel (fullscreen without an address bar):',
                            )}
                          </p>
                          <ol className="space-y-1 list-decimal list-inside text-slate-300">
                            <li>
                              {tr('Descendez tout en bas de cette page et appuyez sur le bouton d’installation (', 'Scroll to the bottom of this page and tap the install button (')}
                              <strong className="text-slate-100">{tr('Installer sur Android', 'Install on Android')}</strong>{' '}
                              {tr('ou ', 'or ')}
                              <strong className="text-slate-100">{tr('Ajouter à l’écran d’accueil', 'Add to Home Screen')}</strong>).
                            </li>
                            <li>
                              {tr('Activez l’option ', 'Enable ')}
                              <strong className="text-emerald-300">{tr('Écran toujours allumé', 'Keep screen awake')}</strong>{' '}
                              {tr('pour éviter que la tablette ne se mette en veille pendant le vol.', 'to keep the tablet from sleeping in flight.')}
                            </li>
                          </ol>
                          <p className="text-[11px] text-slate-400">
                            {tr(
                              'Les fois suivantes : lancez simplement MSFS 2024, double-cliquez sur ',
                              'Next flights: simply start MSFS 2024, double-click ',
                            )}
                            <span className="font-mono-avionics text-slate-300">Lancer_Bridge_TBM850.bat</span>{' '}
                            {tr('et ouvrez l’icône Android Remote Cockpit !', 'and open the Android Remote Cockpit icon!')}
                          </p>
                        </>
                      )}

                      <div className="pt-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => toggleDone(step.id)}
                          className={`cockpit-key inline-flex items-center gap-1.5 rounded-lg px-3 min-h-[36px] text-xs font-semibold transition-colors ${
                            isDone
                              ? 'border border-slate-700 bg-[#0C0F14] text-slate-300 hover:text-white'
                              : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                          <span>{isDone ? tr('Décocher', 'Uncheck') : tr('Étape faite, suivante →', 'Step done, next →')}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>

          {/* Troubleshooting Accordion */}
          <div className="rounded-xl border border-slate-800 bg-[#0C0F14] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowHelp((v) => !v)}
              className="w-full px-3 py-2.5 flex items-center justify-between text-xs font-semibold text-slate-200 hover:bg-[#141922]"
              aria-expanded={showHelp}
            >
              <span className="flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-sky-400" />
                {tr('Un souci ? Les 4 problèmes les plus fréquents', 'Having trouble? Top 4 common issues')}
              </span>
              {showHelp ? (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-400" />
              )}
            </button>

            {showHelp && (
              <div className="px-3 pb-3 pt-1 space-y-2.5 text-xs text-slate-300 border-t border-slate-800/80 leading-relaxed">
                <div>
                  <div className="font-semibold text-amber-200">
                    {tr('1. « \'python\' n’est pas reconnu »', '1. "\'python\' is not recognized"')}
                  </div>
                  <p className="text-slate-400">
                    {tr('La case ', 'The ')}
                    <strong className="text-slate-200">Add Python to PATH</strong>{' '}
                    {tr(
                      'n’a pas été cochée. Relancez l’installateur Python, choisissez Modify / Repair ou désinstallez puis réinstallez en cochant cette case, puis redémarrez le PC.',
                      'checkbox was missed. Re-run the Python installer, choose Modify / Repair (or reinstall with that box checked), then reboot the PC.',
                    )}
                  </p>
                </div>
                <div>
                  <div className="font-semibold text-amber-200">
                    {tr('2. Fonctionne sur PC mais la tablette reste sur « PC Déconnecté »', '2. Works on PC but tablet stays on "PC Disconnected"')}
                  </div>
                  <p className="text-slate-400">
                    {tr('Sur le ', 'On ')}
                    <strong className="text-slate-200">PC</strong> :{' '}
                    {tr('vérifiez l’IP exacte dans la fenêtre noire et relancez ', 'verify the exact IP in the console window and rerun ')}
                    <span className="font-mono-avionics text-slate-200">Lancer_Bridge_TBM850.bat</span>{' '}
                    {tr('(débloque ', '(unblocks ')}
                    <span className="font-mono-avionics text-slate-200">python.exe</span>{' '}
                    {tr('et les ports ', 'and ports ')}
                    <span className="font-mono-avionics text-slate-200">8765/8766</span>{' '}
                    {tr('sur réseaux Privé + Public). Sur la ', 'on Private + Public networks). On the ')}
                    <strong className="text-slate-200">{tr('tablette', 'tablet')}</strong> :{' '}
                    {tr('vérifiez même Wi-Fi, coupez 4G/5G et VPN.', 'check you are on the same Wi-Fi, disable mobile data and VPN.')}
                  </p>
                </div>
                <div>
                  <div className="font-semibold text-amber-200">
                    {tr('3. Tablette : certificat accepté mais « Impossible de joindre wss:// »', '3. Tablet: certificate accepted but "Unable to reach wss://"')}
                  </div>
                  <p className="text-slate-400">
                    {tr('Fermez complètement Chrome / l’icône ARC puis rouvrez-la. Si Chrome Android bloque toujours le certificat auto-signé sur ', 'Force-close Chrome / the ARC icon and reopen it. If Android Chrome still blocks the self-signed certificate on ')}
                    <span className="font-mono-avionics text-slate-200">wss://</span>,{' '}
                    {tr('basculez dans l’onglet Connexion sur ', 'switch in the Connection tab to ')}{' '}
                    <strong className="text-slate-200">{tr('ws:// (Secours 8766)', 'ws:// (Fallback 8766)')}</strong>{' '}
                    {tr('et dans Chrome (icône à gauche de l’URL → ', 'and in Chrome (icon left of URL → ')}
                    <em>{tr('Paramètres du site → Contenu non sécurisé → Autoriser', 'Site settings → Insecure content → Allow')}</em>
                    {tr('), puis rechargez.', '), then reload.')}
                  </p>
                </div>
                <div>
                  <div className="font-semibold text-amber-200">
                    {tr('4. Les boutons ne réagissent pas dans MSFS 2024', '4. Buttons do not respond in MSFS 2024')}
                  </div>
                  <p className="text-slate-400">
                    {tr('Vérifiez que le vol est chargé avec le ', 'Make sure your flight uses the ')}
                    <strong className="text-slate-200">Black Square TBM 850</strong>{' '}
                    {tr('(pas le TBM 930 de base) et que le dossier ', '(not the default TBM 930) and that ')}
                    <span className="font-mono-avionics text-slate-200">mobiflight-event-module</span>{' '}
                    {tr('se trouve bien dans le dossier ', 'is inside MSFS 2024’s ')}
                    <span className="font-mono-avionics text-slate-200">Community</span>{' '}
                    {tr('de MSFS 2024.', 'folder.')}
                  </p>
                </div>
              </div>
            )}
          </div>

          {completedCount > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={resetProgress}
                className="cockpit-key inline-flex items-center gap-1.5 text-[11px] text-slate-400 hover:text-slate-200 px-2 py-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{tr('Réinitialiser la progression', 'Reset progress')}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};

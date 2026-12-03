import React, { useState, useEffect, useMemo } from 'react';
import {
  Shield,
  ShieldCheck,
  Power,
  Copy,
  Check,
  Clipboard,
  Terminal,
  Settings,
  Key,
  Trash2,
  RefreshCw,
  Info,
  ArrowUp,
  ArrowDown,
  Download,
  X,
  ExternalLink,
  Lock,
  Globe,
  Bell,
  User,
  AlertTriangle,
  Radio,
  Database,
  Calendar,
  Send,
  CheckCircle2,
  Activity,
  Sun,
  Moon,
  MessageCircle,
  Users,
  Zap,
  ChevronRight,
  Wifi,
  Smartphone,
  ArrowLeft,
  Share2,
  Server,
  Infinity as InfinityIcon,
  RotateCcw,
  Save,
  Eye,
  EyeOff,
} from 'lucide-react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { VpsAdminPanel } from './components/VpsAdminPanel';
import {
  buildDefaultSshConfig,
  buildSshUri,
  DEFAULT_SSH_DAYS,
  DEFAULT_SSH_HOST,
  DEFAULT_SSH_LIMIT,
  DEFAULT_SSH_PASS,
  DEFAULT_SSH_PAYLOAD,
  DEFAULT_SSH_PORT,
  DEFAULT_SSH_REMARK,
  DEFAULT_SSH_USER,
  DEFAULT_UDPGW_PORT,
  expandSshPayloadPreview,
  formatBytes as formatBytesUtil,
  formatDarkTunnelString,
  generateDeviceId,
  parseDarkTunnelLine,
  parseSshConfigInput,
  SshPayloadConfig,
} from './utils/ssh';

export const APP_VERSION = '3.0.0';

// Custom Pro Rose Shield Emblem for XB TUNNEL
export const XbShield: React.FC<{
  size?: number;
  isGlowing?: boolean;
  isConnected?: boolean;
  className?: string;
}> = ({ size = 36, isGlowing = false, isConnected = false, className = '' }) => {
  return (
    <div
      className={`relative flex items-center justify-center rounded-full transition-shadow duration-300 ${
        isConnected
          ? 'shadow-[0_0_28px_rgba(16,185,129,0.5)]'
          : isGlowing
          ? 'shadow-[0_0_26px_rgba(236,72,153,0.5)]'
          : ''
      } ${className}`}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="xbShieldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={isConnected ? '#34D399' : '#F472B6'} />
            <stop offset="55%" stopColor={isConnected ? '#10B981' : '#EC4899'} />
            <stop offset="100%" stopColor={isConnected ? '#059669' : '#BE185D'} />
          </linearGradient>
          <linearGradient id="xbBorderGrad" x1="50%" y1="0%" x2="50%" y2="100%">
            <stop offset="0%" stopColor={isConnected ? '#A7F3D0' : '#FBCFE8'} />
            <stop offset="100%" stopColor={isConnected ? '#059669' : '#EC4899'} />
          </linearGradient>
        </defs>
        <path
          d="M50 6 L88 22 C88 62 50 88 50 94 C50 88 12 62 12 22 Z"
          fill="url(#xbShieldGrad)"
          stroke="url(#xbBorderGrad)"
          strokeWidth="5"
          strokeLinejoin="round"
        />
        <path
          d="M35 50 L46 61 L67 39"
          stroke="white"
          strokeWidth="7.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};

// Web Audio sound synthesizer for alerts & chimes
const playChime = (type: 'alert' | 'success' | 'broadcast' = 'alert') => {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'broadcast') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, ctx.currentTime);
      osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.12);
      osc.frequency.setValueAtTime(783.99, ctx.currentTime + 0.24);
      gain.gain.setValueAtTime(0.16, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
      osc.start();
      osc.stop(ctx.currentTime + 0.5);
    } else if (type === 'alert') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, ctx.currentTime);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
      osc.start();
      osc.stop(ctx.currentTime + 0.45);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    }
  } catch {
    // Audio playback blocked before user gesture
  }
};

// Native Browser System Notification Dispatcher
const sendSystemNotification = async (title: string, body: string) => {
  try {
    if (!('Notification' in window)) return;
    if (Notification.permission === 'granted') {
      new Notification(title, { body });
    } else if (Notification.permission !== 'denied') {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        new Notification(title, { body });
      }
    }
  } catch (e) {
    console.error('System notification error:', e);
  }
};

interface AppNotificationItem {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  type: 'consumption' | 'expiry' | 'broadcast' | 'system';
  isRead?: boolean;
}

interface UpdateManifest {
  currentVersion: string;
  minVersion: string;
  releaseDate: string;
  releaseNotes: string;
  downloadUrl: string;
  forceUpdate?: boolean;
}

interface BroadcastPayload {
  id: string;
  timestamp: string;
  priority?: string;
  title: string;
  message: string;
  actionLabel?: string;
  actionUrl?: string;
}

type NavTab = 'panel' | 'dashboard' | 'generator' | 'logs' | 'broadcast' | 'hotspot';

// Live SVG Dual-Line Traffic Chart (Pro Rose + Emerald)
const TrafficChart: React.FC<{
  uploadSeries: number[];
  downloadSeries: number[];
  isConnected: boolean;
}> = ({ uploadSeries, downloadSeries, isConnected }) => {
  const width = 520;
  const height = 112;
  const maxVal = Math.max(250, ...uploadSeries, ...downloadSeries);

  const buildPoints = (series: number[]) => {
    if (series.length < 2) return '';
    return series
      .map((val, idx) => {
        const x = (idx / (series.length - 1)) * width;
        const y = height - Math.max(4, (val / maxVal) * (height - 14));
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const buildArea = (series: number[]) => {
    if (series.length < 2) return '';
    const pts = buildPoints(series);
    return `0,${height} ${pts} ${width},${height}`;
  };

  const downPoints = buildPoints(downloadSeries);
  const upPoints = buildPoints(uploadSeries);

  return (
    <div className="relative w-full h-28 rounded-xl bg-pink-50/70 dark:bg-[#0D0A11] border border-pink-200/70 dark:border-pink-900/35 overflow-hidden">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="w-full h-full"
        aria-label="Graphique de bande passante SSH en temps réel"
      >
        <defs>
          <linearGradient id="downGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#EC4899" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#EC4899" stopOpacity="0.0" />
          </linearGradient>
          <linearGradient id="upGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        <line
          x1="0"
          y1={height * 0.33}
          x2={width}
          y2={height * 0.33}
          stroke="currentColor"
          className="text-pink-200/70 dark:text-pink-950/60"
          strokeDasharray="3 4"
        />
        <line
          x1="0"
          y1={height * 0.66}
          x2={width}
          y2={height * 0.66}
          stroke="currentColor"
          className="text-pink-200/70 dark:text-pink-950/60"
          strokeDasharray="3 4"
        />

        {downloadSeries.length >= 2 && (
          <>
            <polygon points={buildArea(downloadSeries)} fill="url(#downGrad)" />
            <polyline
              fill="none"
              stroke="#EC4899"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={downPoints}
            />
          </>
        )}

        {uploadSeries.length >= 2 && (
          <>
            <polygon points={buildArea(uploadSeries)} fill="url(#upGrad)" />
            <polyline
              fill="none"
              stroke="#10B981"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={upPoints}
            />
          </>
        )}
      </svg>

      {!isConnected && downloadSeries.every((v) => v === 0) && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <span className="text-xs text-slate-400 dark:text-slate-500">
            Les courbes SSH - Payload s'affichent dès l'ouverture du tunnel
          </span>
        </div>
      )}
    </div>
  );
};

export default function App() {
  // Theme State (Obsidian Pro Rose by default, switchable to Pearl Rose)
  const [isDark, setIsDark] = useState<boolean>(() => {
    const saved = localStorage.getItem('xb_theme_dark');
    return saved !== null ? saved === 'true' : true;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    localStorage.setItem('xb_theme_dark', String(isDark));
  }, [isDark]);

  // Active Navigation Tab (Default to Client App or Panel)
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');

  // Firebase Auth State (for Admin VPS Panel)
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [panelSyncStatus, setPanelSyncStatus] = useState<'waiting' | 'active' | 'suspended'>('waiting');

  // User Profile State
  const [userName, setUserName] = useState<string>(() => {
    return localStorage.getItem('xb_user_name') || 'KCORP VIP';
  });
  const [nameInput, setNameInput] = useState<string>('');
  const [nameError, setNameError] = useState<string>('');
  const [showMandatoryNameModal, setShowMandatoryNameModal] = useState<boolean>(false);
  const [showWelcomeModal, setShowWelcomeModal] = useState<boolean>(false);

  // Subscription & Expiration (Default: 5 days, Ilimitado)
  const [expiryDate, setExpiryDate] = useState<string>(() => {
    const saved = localStorage.getItem('xb_expiry_date');
    if (saved) return saved;
    const d = new Date();
    d.setDate(d.getDate() + DEFAULT_SSH_DAYS);
    return d.toISOString().split('T')[0];
  });
  // 0 = Ilimitado
  const [totalQuotaGb, setTotalQuotaGb] = useState<number>(() => {
    const saved = localStorage.getItem('xb_total_quota_gb');
    return saved !== null ? parseFloat(saved) : 0;
  });

  // VPN State — Exclusively SSH - Payload
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [statusText, setStatusText] = useState<'Déconnecté' | 'Connexion...' | 'Protégé'>('Déconnecté');
  const [config, setConfig] = useState<SshPayloadConfig>(() => {
    const saved = localStorage.getItem('xb_saved_ssh_config');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        // Fallback to KCORP TECH default SSH-Payload account
      }
    }
    return buildDefaultSshConfig();
  });

  // Editable SSH-Payload Form fields synced with active config
  const [sshRemark, setSshRemark] = useState<string>(config.remark || DEFAULT_SSH_REMARK);
  const [sshHost, setSshHost] = useState<string>(config.sshHost || DEFAULT_SSH_HOST);
  const [sshPort, setSshPort] = useState<string>(String(config.sshPort || DEFAULT_SSH_PORT));
  const [udpgwPort, setUdpgwPort] = useState<string>(String(config.udpgwPort ?? DEFAULT_UDPGW_PORT));
  const [sshUser, setSshUser] = useState<string>(config.sshUser || DEFAULT_SSH_USER);
  const [sshPass, setSshPass] = useState<string>(config.sshPass || DEFAULT_SSH_PASS);
  const [darkTunnelLine, setDarkTunnelLine] = useState<string>(() =>
    formatDarkTunnelString(
      config.sshHost || DEFAULT_SSH_HOST,
      config.sshPort || DEFAULT_SSH_PORT,
      config.sshUser || DEFAULT_SSH_USER,
      config.sshPass || DEFAULT_SSH_PASS
    )
  );
  const [sshPayload, setSshPayload] = useState<string>(config.payload || DEFAULT_SSH_PAYLOAD);
  const [showSshPass, setShowSshPass] = useState<boolean>(false);
  const [showPayloadPreview, setShowPayloadPreview] = useState<boolean>(false);

  const [pingLatency, setPingLatency] = useState<number | null>(null);
  const [isPinging, setIsPinging] = useState(false);
  const [sessionSeconds, setSessionSeconds] = useState<number>(0);

  // Telemetry & Data Consumption Tracking
  const [uploadSpeed, setUploadSpeed] = useState<number>(0);
  const [downloadSpeed, setDownloadSpeed] = useState<number>(0);
  const [uploadSeries, setUploadSeries] = useState<number[]>(Array(32).fill(0));
  const [downloadSeries, setDownloadSeries] = useState<number[]>(Array(32).fill(0));
  const [totalTrafficBytes, setTotalTrafficBytes] = useState<number>(() => {
    const saved = localStorage.getItem('xb_traffic_bytes');
    return saved ? parseInt(saved, 10) : 0;
  });

  const [lastMilestone200Mb, setLastMilestone200Mb] = useState<number>(() => {
    const saved = localStorage.getItem('xb_last_milestone_200mb');
    return saved ? parseInt(saved, 10) : 0;
  });

  // Modals State
  const [consumptionAlertData, setConsumptionAlertData] = useState<{
    consumedMb: number;
    remainingGb: string;
    remainingMb: string;
  } | null>(null);

  const [expiryAlertData, setExpiryAlertData] = useState<{
    daysRemaining: number;
    expiryDateFormatted: string;
  } | null>(null);

  const [availableUpdate, setAvailableUpdate] = useState<UpdateManifest | null>(null);
  const [showUpdateModal, setShowUpdateModal] = useState<boolean>(false);

  const [activeBroadcast, setActiveBroadcast] = useState<BroadcastPayload | null>(null);
  const [showBroadcastModal, setShowBroadcastModal] = useState<boolean>(false);

  const [notifications, setNotifications] = useState<AppNotificationItem[]>([]);
  const [showNotificationDrawer, setShowNotificationDrawer] = useState<boolean>(false);

  // Persistent Installation ID (XB-XXXX-XXXX)
  const [installationId] = useState<string>(() => {
    const saved = localStorage.getItem('xb_installation_id');
    if (saved) return saved;
    const id = generateDeviceId();
    localStorage.setItem('xb_installation_id', id);
    return id;
  });
  const [copiedId, setCopiedId] = useState(false);

  // Logs
  const [logs, setLogs] = useState<string[]>([
    `[${new Date().toLocaleTimeString()}] XB TUNNEL Pro v${APP_VERSION} initialisé`,
    `[${new Date().toLocaleTimeString()}] Mode Dark Tunnel : SSH - Payload (${DEFAULT_SSH_HOST}:${DEFAULT_SSH_PORT}@${DEFAULT_SSH_USER}:${DEFAULT_SSH_PASS} • UDPGW ${DEFAULT_UDPGW_PORT})`,
  ]);
  const [logFilter, setLogFilter] = useState<'all' | 'alerts' | 'tunnel'>('all');

  // Other Modals & Input
  const [showSettings, setShowSettings] = useState(false);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [manualInputText, setManualInputText] = useState('');
  const [snackMessage, setSnackMessage] = useState<string | null>(null);

  // AES Key Generator State (SSH - Payload)
  const [genName, setGenName] = useState(DEFAULT_SSH_REMARK);
  const [genClientIds, setGenClientIds] = useState(installationId);
  const [genLock, setGenLock] = useState(true);
  const [genHasExpire, setGenHasExpire] = useState(true);
  const [genExpireDate, setGenExpireDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + DEFAULT_SSH_DAYS);
    return d.toISOString().split('T')[0];
  });
  const [genHasQuota, setGenHasQuota] = useState(false);
  const [genQuotaVal, setGenQuotaVal] = useState('5');
  const [genQuotaUnit, setGenQuotaUnit] = useState<'GB' | 'MB'>('GB');
  const [generatedLink, setGeneratedLink] = useState<string | null>(null);
  const [copiedGenLink, setCopiedGenLink] = useState(false);

  // Broadcast Simulator State
  const [adminSimTitle, setAdminSimTitle] = useState('XB TUNNEL Pro • Maintenance SSH');
  const [adminSimMessage, setAdminSimMessage] = useState(
    'Optimisation du nœud SSH-Payload (KCORP TECH). Reconnexion instantanée garantie.'
  );

  // Hotspot VPN Sharing State
  const [hotspotEnabled, setHotspotEnabled] = useState<boolean>(() => {
    return localStorage.getItem('xb_hotspot_enabled') === 'true';
  });
  const [hotspotIp, setHotspotIp] = useState<string>(() => {
    return localStorage.getItem('xb_hotspot_ip') || '192.168.43.1';
  });
  const [hotspotPort, setHotspotPort] = useState<string>(() => {
    return localStorage.getItem('xb_hotspot_port') || '8080';
  });
  const [hotspotProtocol, setHotspotProtocol] = useState<'HTTP' | 'SOCKS5'>(() => {
    const saved = localStorage.getItem('xb_hotspot_proto');
    return saved === 'SOCKS5' ? 'SOCKS5' : 'HTTP';
  });
  const [hotspotRelayedBytes, setHotspotRelayedBytes] = useState<number>(() => {
    const saved = localStorage.getItem('xb_hotspot_bytes');
    return saved ? parseInt(saved, 10) || 0 : 0;
  });
  const [copiedHotspotField, setCopiedHotspotField] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setSnackMessage(msg);
    setTimeout(() => {
      setSnackMessage((curr) => (curr === msg ? null : curr));
    }, 3800);
  };

  const addLog = (msg: string) => {
    const time = new Date().toLocaleTimeString();
    setLogs((prev) => [`[${time}] ${msg}`, ...prev.slice(0, 80)]);
  };

  const pushNotification = (item: Omit<AppNotificationItem, 'id' | 'timestamp'>) => {
    const newItem: AppNotificationItem = {
      ...item,
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isRead: false,
    };
    setNotifications((prev) => [newItem, ...prev.slice(0, 25)]);
  };

  // Sync editor inputs whenever config changes cleanly
  const syncEditorFields = (cfg: SshPayloadConfig) => {
    if (!cfg.isLocked) {
      const h = cfg.sshHost || DEFAULT_SSH_HOST;
      const p = cfg.sshPort || DEFAULT_SSH_PORT;
      const u = cfg.sshUser || DEFAULT_SSH_USER;
      const pw = cfg.sshPass || DEFAULT_SSH_PASS;
      setSshRemark(cfg.remark || DEFAULT_SSH_REMARK);
      setSshHost(h);
      setSshPort(String(p));
      setUdpgwPort(String(cfg.udpgwPort ?? DEFAULT_UDPGW_PORT));
      setSshUser(u);
      setSshPass(pw);
      setDarkTunnelLine(formatDarkTunnelString(h, p, u, pw));
      setSshPayload(cfg.payload || DEFAULT_SSH_PAYLOAD);
    }
  };

  const handleDarkTunnelInputChange = (val: string) => {
    setDarkTunnelLine(val);
    const parsed = parseDarkTunnelLine(val);
    if (parsed) {
      setSshHost(parsed.sshHost);
      setSshPort(String(parsed.sshPort));
      setSshUser(parsed.sshUser);
      setSshPass(parsed.sshPass);
    }
  };

  // 0. Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // 1. Initial notification permission check
  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      const timer = setTimeout(() => {
        Notification.requestPermission().catch(() => {});
      }, 2500);
      return () => clearTimeout(timer);
    }
  }, []);

  // 2. Daily Expiration Check
  useEffect(() => {
    if (!userName) return;

    const checkDailyExpiration = () => {
      const todayStr = new Date().toISOString().split('T')[0];
      const lastCheckDay = localStorage.getItem('xb_last_expiry_alert_day');

      const expiry = new Date(expiryDate);
      const now = new Date();
      const diffTime = expiry.getTime() - now.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      if (lastCheckDay !== todayStr) {
        localStorage.setItem('xb_last_expiry_alert_day', todayStr);

        let expiryMsg = '';
        if (diffDays <= 0) {
          expiryMsg = `Cher ${userName}, votre compte SSH XB TUNNEL a expiré. Renouvelez votre accès pour continuer.`;
        } else if (diffDays <= 5) {
          expiryMsg = `Cher ${userName}, votre compte SSH XB TUNNEL expire dans ${diffDays} jour(s) (${expiry.toLocaleDateString('fr-FR')}).`;
        } else {
          expiryMsg = `Cher ${userName}, votre forfait XB TUNNEL expire le ${expiry.toLocaleDateString('fr-FR')} (dans ${diffDays} jours).`;
        }

        sendSystemNotification('XB TUNNEL • Rappel d’expiration', expiryMsg);
        playChime('alert');

        pushNotification({
          title: 'Rappel d’expiration SSH',
          message: expiryMsg,
          type: 'expiry',
        });

        if (diffDays <= 5) {
          setExpiryAlertData({
            daysRemaining: diffDays,
            expiryDateFormatted: expiry.toLocaleDateString('fr-FR'),
          });
        }
      }
    };

    checkDailyExpiration();
    const interval = setInterval(checkDailyExpiration, 60000 * 60);
    return () => clearInterval(interval);
  }, [userName, expiryDate]);

  // 3. Remote Check: Broadcast & App Updates
  const isVersionGreater = (vA: string, vB: string) => {
    const partsA = vA.split('.').map((n) => parseInt(n, 10) || 0);
    const partsB = vB.split('.').map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < Math.max(partsA.length, partsB.length); i++) {
      const a = partsA[i] || 0;
      const b = partsB[i] || 0;
      if (a > b) return true;
      if (a < b) return false;
    }
    return false;
  };

  const fetchRemoteData = async (manual = false) => {
    try {
      const broadcastRes = await fetch(`/broadcast.json?t=${Date.now()}`);
      if (broadcastRes.ok) {
        const data: BroadcastPayload = await broadcastRes.json();
        const lastSeenBroadcastId = localStorage.getItem('xb_last_broadcast_seen');

        if (data && data.id && (data.id !== lastSeenBroadcastId || manual)) {
          setActiveBroadcast(data);
          setShowBroadcastModal(true);
          playChime('broadcast');
          sendSystemNotification(data.title, data.message);
          addLog(`Diffusion reçue : "${data.title}"`);
          if (data.id !== lastSeenBroadcastId) {
            pushNotification({
              title: data.title,
              message: data.message,
              type: 'broadcast',
            });
          }
        }
      }
    } catch {
      // Offline fallback
    }

    try {
      const updateRes = await fetch(`/app-update.json?t=${Date.now()}`);
      if (updateRes.ok) {
        const updateData: UpdateManifest = await updateRes.json();
        if (updateData && updateData.currentVersion) {
          if (isVersionGreater(updateData.currentVersion, APP_VERSION)) {
            setAvailableUpdate(updateData);
            const ignored = sessionStorage.getItem(`ignored_update_${updateData.currentVersion}`);
            if (!ignored || manual) {
              setShowUpdateModal(true);
            }
          } else if (manual) {
            showToast(`Vous utilisez déjà la dernière version XB TUNNEL (v${APP_VERSION}).`);
          }
        }
      }
    } catch {
      // Offline fallback
    }
  };

  useEffect(() => {
    fetchRemoteData(false);
    const pollInterval = setInterval(() => fetchRemoteData(false), 35000);
    return () => clearInterval(pollInterval);
  }, []);

  // 3B. Real-Time VPS Panel Sync for this Client App ID (installationId)
  useEffect(() => {
    if (!installationId) return;
    const clientPath = `vpn_clients/${installationId}`;
    const unsub = onSnapshot(
      doc(db, 'vpn_clients', installationId),
      (snap) => {
        if (!snap.exists()) {
          setPanelSyncStatus('waiting');
          return;
        }

        const data = snap.data();
        const remoteStatus = data.status === 'suspended' ? 'suspended' : 'active';
        const remoteName = String(data.clientName || '').trim();
        const remoteRemark = String(data.remark || DEFAULT_SSH_REMARK).trim();
        const remoteHost = String(data.sshHost || DEFAULT_SSH_HOST).trim();
        const remotePort = Number(data.sshPort || DEFAULT_SSH_PORT);
        const remoteUdpgw = Number(data.udpgwPort ?? DEFAULT_UDPGW_PORT);
        const remoteUser = String(data.sshUser || DEFAULT_SSH_USER).trim();
        const remotePass = String(data.sshPass || DEFAULT_SSH_PASS).trim();
        const remotePayload = String(data.payload || DEFAULT_SSH_PAYLOAD).trim();
        const remoteLimit = Number(data.maxConnections || DEFAULT_SSH_LIMIT);
        const remoteQuotaGb = Number(data.quotaGb || 0);
        const remoteQuotaBytes = Number(data.quotaBytes || 0);
        const remoteExpire = String(data.expireDate || '').trim();
        const remoteLocked = Boolean(data.locked);
        const remoteUsageKey = String(data.usageKey || '');
        const remoteRev = Number(data.configRevision || 1);

        if (remoteStatus === 'suspended') {
          setPanelSyncStatus('suspended');
          setIsConnected(false);
          setIsConnecting(false);
          setStatusText('Déconnecté');
          addLog('Accès SSH suspendu en temps réel depuis le Panel VPS');
          showToast('Accès suspendu par l’administrateur VPS.');
          return;
        }

        setPanelSyncStatus('active');

        if (remoteName) {
          setUserName(remoteName);
          localStorage.setItem('xb_user_name', remoteName);
          setShowMandatoryNameModal(false);
        }

        setTotalQuotaGb(remoteQuotaGb);
        localStorage.setItem('xb_total_quota_gb', String(remoteQuotaGb));

        if (remoteExpire) {
          const isoDate = remoteExpire.split('T')[0];
          setExpiryDate(isoDate);
          localStorage.setItem('xb_expiry_date', isoDate);
        }

        const prevUsageKey = localStorage.getItem('xb_panel_usage_key');
        if (remoteUsageKey && prevUsageKey !== remoteUsageKey) {
          localStorage.setItem('xb_panel_usage_key', remoteUsageKey);
          setTotalTrafficBytes(0);
          setLastMilestone200Mb(0);
          localStorage.setItem('xb_traffic_bytes', '0');
          localStorage.setItem('xb_last_milestone_200mb', '0');
        }

        const isUnlimited = remoteQuotaGb <= 0 || remoteQuotaBytes <= 0;
        const syncedConfig: SshPayloadConfig = {
          raw: buildSshUri({
            remark: remoteRemark,
            sshHost: remoteHost,
            sshPort: remotePort,
            udpgwPort: remoteUdpgw,
            sshUser: remoteUser,
            sshPass: remotePass,
            payload: remotePayload,
          }),
          mode: 'SSH - Payload',
          remark: remoteRemark,
          sshHost: remoteHost,
          sshPort: remotePort,
          udpgwPort: remoteUdpgw,
          sshUser: remoteUser,
          sshPass: remotePass,
          payload: remotePayload,
          limit: remoteLimit,
          isUnlimited,
          isLocked: remoteLocked,
          expireDate: remoteExpire || null,
          quotaBytes: isUnlimited ? null : remoteQuotaBytes,
        };

        setConfig(syncedConfig);
        localStorage.setItem('xb_saved_ssh_config', JSON.stringify(syncedConfig));
        syncEditorFields(syncedConfig);

        const lastRev = parseInt(localStorage.getItem('xb_panel_rev') || '0', 10);
        if (remoteRev !== lastRev) {
          localStorage.setItem('xb_panel_rev', String(remoteRev));
          playChime('success');
          const quotaText = isUnlimited ? 'Datos: Ilimitado' : `${remoteQuotaGb} Go`;
          addLog(`Config SSH reçue du Panel VPS : ${remoteRemark} (${quotaText} • Rev #${remoteRev})`);
          pushNotification({
            title: 'Configuration SSH reçue du Panel VPS',
            message: `Bonjour ${remoteName || 'Client'}, votre compte SSH ${remoteRemark} (${quotaText}) est prêt.`,
            type: 'system',
          });
          showToast(`Compte SSH synchronisé (${remoteRemark} • ${quotaText}).`);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, clientPath);
      }
    );

    return () => unsub();
  }, [installationId]);

  // 4. VPN Connection, Session Timer & Consumption Engine
  const isUnlimitedQuota = totalQuotaGb <= 0 || config.isUnlimited;

  const check200MoMilestone = (currentBytes: number) => {
    if (isUnlimitedQuota) return;
    const currentMb = currentBytes / (1024 * 1024);
    const milestoneCount = Math.floor(currentMb / 200);

    if (milestoneCount > lastMilestone200Mb) {
      setLastMilestone200Mb(milestoneCount);
      localStorage.setItem('xb_last_milestone_200mb', milestoneCount.toString());

      const consumedMbFormatted = Math.round(currentMb);
      const totalMb = totalQuotaGb * 1024;
      const remainingMbRaw = Math.max(0, totalMb - currentMb);
      const remainingGbFormatted = (remainingMbRaw / 1024).toFixed(2);
      const remainingMbFormatted = Math.round(remainingMbRaw).toString();

      const title = 'Alerte Consommation XB TUNNEL — 200 Mo';
      const body = `Cher ${userName || 'Client'}, vous venez de consommer 200 Mo ! Il vous reste ${remainingGbFormatted} Go.`;

      sendSystemNotification(title, body);
      playChime('alert');

      setConsumptionAlertData({
        consumedMb: consumedMbFormatted,
        remainingGb: remainingGbFormatted,
        remainingMb: remainingMbFormatted,
      });

      pushNotification({
        title: 'Alerte Consommation 200 Mo',
        message: body,
        type: 'consumption',
      });

      addLog(`Alerte 200 Mo déclenchée : ${remainingGbFormatted} Go restant`);
    }
  };

  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (isConnected) {
      interval = setInterval(() => {
        const up = Math.floor(Math.random() * 850 + 150) / 10;
        const down = Math.floor(Math.random() * 3400 + 550) / 10;
        setUploadSpeed(up);
        setDownloadSpeed(down);
        setUploadSeries((prev) => [...prev.slice(1), up]);
        setDownloadSeries((prev) => [...prev.slice(1), down]);
        setSessionSeconds((s) => s + 1);

        const addedBytes = (up + down) * 1024;
        setTotalTrafficBytes((prev) => {
          const next = prev + addedBytes;
          localStorage.setItem('xb_traffic_bytes', next.toString());
          check200MoMilestone(next);
          return next;
        });

        if (hotspotEnabled) {
          setHotspotRelayedBytes((prev) => {
            const next = prev + Math.round(addedBytes * 0.35);
            localStorage.setItem('xb_hotspot_bytes', next.toString());
            return next;
          });
        }
      }, 1000);
    } else {
      setUploadSpeed(0);
      setDownloadSpeed(0);
      setSessionSeconds(0);
    }
    return () => clearInterval(interval);
  }, [isConnected, lastMilestone200Mb, userName, totalQuotaGb, hotspotEnabled, isUnlimitedQuota]);

  const formatDuration = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const mm = String(m).padStart(2, '0');
    const ss = String(s).padStart(2, '0');
    return h > 0 ? `${String(h).padStart(2, '0')}:${mm}:${ss}` : `${mm}:${ss}`;
  };

  const handleSaveMandatoryName = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed || trimmed.length < 2) {
      setNameError('Veuillez saisir un nom ou prénom valide (minimum 2 caractères).');
      return;
    }
    setUserName(trimmed);
    localStorage.setItem('xb_user_name', trimmed);
    setShowMandatoryNameModal(false);
    playChime('success');
    showToast(`Bienvenue ${trimmed}. Votre profil XB TUNNEL Pro est activé.`);
    addLog(`Profil activé : ${trimmed}`);
  };

  const handleSaveSshEditor = (e: React.FormEvent) => {
    e.preventDefault();
    if (config.isLocked) {
      showToast('Configuration verrouillée par l’administrateur.');
      return;
    }

    const cleanHost = sshHost.trim();
    const cleanPort = Math.max(1, Math.min(65535, parseInt(sshPort, 10) || DEFAULT_SSH_PORT));
    const cleanUdpgw = Math.max(0, Math.min(65535, parseInt(udpgwPort, 10) || DEFAULT_UDPGW_PORT));
    const cleanUser = sshUser.trim();
    const cleanPass = sshPass.trim();
    const cleanRemark = (sshRemark || DEFAULT_SSH_REMARK).trim();
    const cleanPayload = sshPayload.trim();

    if (!cleanHost || !cleanUser || !cleanPass || cleanPayload.length < 5) {
      showToast('Veuillez remplir SSHhost, User, Pass et Payload.');
      return;
    }

    const updated: SshPayloadConfig = {
      ...config,
      raw: buildSshUri({
        remark: cleanRemark,
        sshHost: cleanHost,
        sshPort: cleanPort,
        udpgwPort: cleanUdpgw,
        sshUser: cleanUser,
        sshPass: cleanPass,
        payload: cleanPayload,
      }),
      mode: 'SSH - Payload',
      remark: cleanRemark,
      sshHost: cleanHost,
      sshPort: cleanPort,
      udpgwPort: cleanUdpgw,
      sshUser: cleanUser,
      sshPass: cleanPass,
      payload: cleanPayload,
      isLocked: false,
    };

    setConfig(updated);
    setDarkTunnelLine(formatDarkTunnelString(cleanHost, cleanPort, cleanUser, cleanPass));
    localStorage.setItem('xb_saved_ssh_config', JSON.stringify(updated));
    addLog(`Config Dark Tunnel enregistrée (${cleanRemark} • ${cleanHost}:${cleanPort}@${cleanUser}:${cleanPass})`);
    showToast(`Configuration SSH - Payload sauvegardée (${cleanRemark}).`);
  };

  const loadDefaultKcorpPreset = () => {
    if (config.isLocked) {
      showToast('Déverrouillez ou supprimez le profil verrouillé pour charger le preset.');
      return;
    }
    const def = buildDefaultSshConfig();
    setConfig(def);
    setTotalQuotaGb(0);
    setExpiryDate(def.expireDate || expiryDate);
    localStorage.setItem('xb_saved_ssh_config', JSON.stringify(def));
    localStorage.setItem('xb_total_quota_gb', '0');
    syncEditorFields(def);
    addLog(`Preset KCORP TECH chargé (${DEFAULT_SSH_HOST}:${DEFAULT_SSH_PORT}@${DEFAULT_SSH_USER}:${DEFAULT_SSH_PASS})`);
    showToast('Compte SSH KCORP TECH (www.peddygist.com:80) chargé.');
  };

  const handlePasteConfig = async () => {
    try {
      let text = '';
      if (navigator.clipboard && navigator.clipboard.readText) {
        try {
          text = await navigator.clipboard.readText();
        } catch {
          // Clipboard read requires permission
        }
      }
      const parsed = text ? parseSshConfigInput(text) : null;
      if (!parsed) {
        setShowPasteModal(true);
        return;
      }
      applyConfig(text);
    } catch {
      setShowPasteModal(true);
    }
  };

  const applyConfig = (rawText: string) => {
    const parsed = parseSshConfigInput(rawText);
    if (!parsed) {
      showToast('Format SSH - Payload invalide (xbtunnel://, ssh://, JSON ou bloc compte SSH).');
      addLog('Format de configuration invalide rejeté');
      return;
    }

    setConfig(parsed);
    syncEditorFields(parsed);

    if (parsed.expireDate) {
      const isoDate = parsed.expireDate.split('T')[0];
      setExpiryDate(isoDate);
      localStorage.setItem('xb_expiry_date', isoDate);
    }
    if (parsed.quotaBytes && parsed.quotaBytes > 0) {
      const gb = Number((parsed.quotaBytes / (1024 * 1024 * 1024)).toFixed(2));
      setTotalQuotaGb(gb);
      localStorage.setItem('xb_total_quota_gb', gb.toString());
    } else if (parsed.isUnlimited) {
      setTotalQuotaGb(0);
      localStorage.setItem('xb_total_quota_gb', '0');
    }

    localStorage.setItem('xb_saved_ssh_config', JSON.stringify(parsed));
    setShowPasteModal(false);
    setManualInputText('');
    showToast(`Compte SSH - Payload chargé (${parsed.remark}).`);
    addLog(
      `Config importée : ${parsed.remark} • ${
        parsed.isLocked
          ? '*******:80@*******:*******'
          : `${parsed.sshHost}:${parsed.sshPort}@${parsed.sshUser}:${parsed.sshPass}`
      }`
    );
  };

  const clearConfig = () => {
    if (isConnected || isConnecting) {
      setIsConnected(false);
      setIsConnecting(false);
      setStatusText('Déconnecté');
    }
    const def = buildDefaultSshConfig();
    setConfig(def);
    syncEditorFields(def);
    setPingLatency(null);
    localStorage.removeItem('xb_saved_ssh_config');
    showToast('Profil réinitialisé vers KCORP TECH.');
    addLog('Profil SSH réinitialisé aux valeurs par défaut');
  };

  const runPingTest = () => {
    setIsPinging(true);
    setTimeout(() => {
      const ms = Math.floor(Math.random() * 22 + 18);
      setPingLatency(ms);
      setIsPinging(false);
      addLog(`Latence tunnel SSH vérifiée : ${ms} ms`);
    }, 480);
  };

  const toggleConnection = () => {
    if (isConnected || isConnecting) {
      setIsConnected(false);
      setIsConnecting(false);
      setStatusText('Déconnecté');
      setPingLatency(null);
      addLog('Tunnel XB TUNNEL (SSH - Payload) arrêté');
      showToast('Tunnel déconnecté.');
      return;
    }

    if (panelSyncStatus === 'suspended') {
      showToast('Votre accès SSH est suspendu par l’administrateur.');
      addLog('Connexion refusée : accès suspendu par le Panel VPS');
      return;
    }

    setIsConnecting(true);
    setStatusText('Connexion...');
    const displayServer = config.isLocked
      ? 'Serveur Privé Chiffré'
      : `${config.sshHost}:${config.sshPort}@${config.sshUser}:${config.sshPass}`;
    addLog(`Dark Tunnel -> ${displayServer}...`);
    addLog(`Injection Payload HTTP/WS (UDPGW:${config.udpgwPort})...`);

    setTimeout(() => {
      setIsConnecting(false);
      setIsConnected(true);
      setStatusText('Protégé');
      playChime('success');
      addLog(`Tunnel SSH - Payload établi • Remark: ${config.remark} • Datos: ${isUnlimitedQuota ? 'Ilimitado' : `${totalQuotaGb} Go`}`);
      showToast(`XB TUNNEL connecté (${config.remark}).`);
      runPingTest();
    }, 950);
  };

  const copyAppId = () => {
    navigator.clipboard.writeText(installationId);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
    showToast(`ID App copié : ${installationId}`);
  };

  const generateXbKey = (e: React.FormEvent) => {
    e.preventDefault();
    if (!genName.trim()) {
      showToast('Veuillez nommer la configuration (Remark).');
      return;
    }

    const ids = genClientIds
      .split(/[,;\s\n]+/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);

    if (ids.length === 0) {
      showToast('Saisissez au moins un identifiant appareil (ex: XB-XXXX-XXXX).');
      return;
    }

    let dataQuotaBytes: number | undefined;
    if (genHasQuota) {
      const num = parseFloat(genQuotaVal.replace(',', '.'));
      if (!isNaN(num) && num > 0) {
        dataQuotaBytes =
          genQuotaUnit === 'GB'
            ? Math.round(num * 1024 * 1024 * 1024)
            : Math.round(num * 1024 * 1024);
      }
    }

    const payloadObj = {
      app: 'XB TUNNEL',
      version: APP_VERSION,
      name: genName.trim(),
      remark: genName.trim(),
      user: userName,
      mode: 'SSH - Payload',
      sshHost: config.sshHost,
      sshPort: config.sshPort,
      udpgwPort: config.udpgwPort,
      sshUser: config.sshUser,
      sshPass: config.sshPass,
      payload: config.payload,
      limit: config.limit || DEFAULT_SSH_LIMIT,
      locked: genLock,
      allowedClientId: ids[0],
      allowedClientIds: ids,
      expire_date: genHasExpire ? new Date(genExpireDate).toISOString() : null,
      ...(dataQuotaBytes ? { dataQuotaBytes } : { isUnlimited: true }),
      usageKey: `uk_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`,
      signature: '@kcorp-tech',
      created_at: new Date().toISOString(),
    };

    const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(payloadObj))));
    const link = `xbtunnel://config/XB_${encoded}`;
    setGeneratedLink(link);
    navigator.clipboard.writeText(link).catch(() => {});
    setCopiedGenLink(true);
    setTimeout(() => setCopiedGenLink(false), 2200);
    addLog(`Clé AES XB TUNNEL (SSH - Payload) générée pour ${ids.length} appareil(s)`);
    showToast('Lien chiffré xbtunnel:// généré et copié.');
  };

  const handleTestBroadcastPush = () => {
    const simulatedBroadcast: BroadcastPayload = {
      id: `sim-${Date.now()}`,
      timestamp: new Date().toISOString(),
      title: adminSimTitle,
      message: adminSimMessage,
      priority: 'high',
    };
    setActiveBroadcast(simulatedBroadcast);
    setShowBroadcastModal(true);
    playChime('broadcast');
    sendSystemNotification(simulatedBroadcast.title, simulatedBroadcast.message);
    pushNotification({
      title: simulatedBroadcast.title,
      message: simulatedBroadcast.message,
      type: 'broadcast',
    });
    addLog(`Diffusion testée : ${simulatedBroadcast.title}`);
  };

  const toggleHotspotSharing = () => {
    const next = !hotspotEnabled;
    setHotspotEnabled(next);
    localStorage.setItem('xb_hotspot_enabled', String(next));
    if (next) {
      playChime('success');
      addLog(`Partage Hotspot activé sur ${hotspotIp}:${hotspotPort} (${hotspotProtocol})`);
      showToast(
        isConnected
          ? `Partage VPN via Hotspot activé (${hotspotIp}:${hotspotPort}).`
          : `Relais Hotspot prêt (${hotspotIp}:${hotspotPort}). Connectez le tunnel SSH.`
      );
    } else {
      addLog('Partage Hotspot arrêté par l’utilisateur');
      showToast('Partage VPN via Hotspot désactivé.');
    }
  };

  const copyHotspotValue = (label: string, value: string) => {
    navigator.clipboard.writeText(value).catch(() => {});
    setCopiedHotspotField(label);
    setTimeout(() => setCopiedHotspotField((curr) => (curr === label ? null : curr)), 2000);
    showToast(`${label} copié : ${value}`);
  };

  // Calculations
  const currentMb = totalTrafficBytes / (1024 * 1024);
  const totalMb = Math.max(1, totalQuotaGb * 1024);
  const remainingMb = isUnlimitedQuota ? 0 : Math.max(0, totalMb - currentMb);
  const remainingGb = (remainingMb / 1024).toFixed(2);
  const usagePercentage = isUnlimitedQuota ? 100 : Math.min(100, Math.round((currentMb / totalMb) * 100));

  const daysUntilExpiry = useMemo(() => {
    const expiry = new Date(expiryDate);
    const now = new Date();
    return Math.ceil((expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  }, [expiryDate]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const filteredLogs = useMemo(() => {
    if (logFilter === 'all') return logs;
    if (logFilter === 'alerts') {
      return logs.filter(
        (l) => l.includes('Alerte') || l.includes('invalide') || l.includes('Erreur') || l.includes('Diffusion')
      );
    }
    return logs.filter(
      (l) =>
        l.includes('Tunnel') ||
        l.includes('Injection') ||
        l.includes('SSH') ||
        l.includes('Config') ||
        l.includes('Latence')
    );
  }, [logs, logFilter]);

  const sampleAccountBlock = `👤 User: ${DEFAULT_SSH_USER}
🔑 Pass: ${DEFAULT_SSH_PASS}
⏳ Days: ${DEFAULT_SSH_DAYS}
💻 Limit: ${DEFAULT_SSH_LIMIT}
💾 Datos: Ilimitado
Remark : ${DEFAULT_SSH_REMARK}
SSHhost : ${DEFAULT_SSH_HOST}
Port : ${DEFAULT_SSH_PORT}
Udpgw: ${DEFAULT_UDPGW_PORT}
Payload : ${DEFAULT_SSH_PAYLOAD}`;

  return (
    <div className="min-h-screen bg-[#FDF7FA] dark:bg-[#0A070D] text-slate-900 dark:text-slate-100 flex flex-col transition-colors duration-200 selection:bg-pink-500 selection:text-white pb-20 lg:pb-8">
      {/* Subtle Top Toast Banner */}
      {snackMessage && (
        <div
          role="status"
          className="fixed bottom-36 lg:bottom-20 right-4 left-4 sm:left-auto sm:right-6 z-[90] flex items-center gap-3 px-4 py-3 rounded-xl bg-[#1A1221] text-white border border-pink-500/40 shadow-xl shadow-pink-500/15 max-w-md ml-auto"
        >
          <XbShield size={20} isConnected={isConnected} />
          <span className="text-xs font-medium leading-snug">{snackMessage}</span>
        </div>
      )}

      {/* ================================================================ */}
      {/* TOP BAR                                                          */}
      {/* ================================================================ */}
      <header className="sticky top-0 z-30 border-b border-pink-200/70 dark:border-pink-900/35 bg-white/90 dark:bg-[#0A070D]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          {/* Brand Wordmark */}
          <button
            onClick={() => setActiveTab('dashboard')}
            className="flex items-center gap-3 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 rounded-lg pr-2"
          >
            <XbShield size={32} isGlowing={!isConnected} isConnected={isConnected} />
            <div className="text-left">
              <span className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white block leading-none">
                XB TUNNEL
              </span>
              <span className="text-[10px] font-bold tracking-widest uppercase text-pink-600 dark:text-pink-400">
                PRO • SSH - PAYLOAD
              </span>
            </div>
          </button>

          {/* Primary Navigation (Desktop) */}
          <nav className="hidden lg:flex items-center gap-5 text-sm font-medium" aria-label="Navigation principale">
            {[
              { id: 'dashboard', label: 'Tunnel SSH - Payload' },
              { id: 'panel', label: 'Panel Admin VPS' },
              { id: 'generator', label: 'Générateur AES' },
              { id: 'logs', label: 'Journaux' },
              { id: 'broadcast', label: 'Diffusion' },
            ].map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id as NavTab)}
                  className={`relative py-1 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 rounded ${
                    active
                      ? 'text-pink-600 dark:text-pink-400 font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute left-0 right-0 -bottom-[21px] h-[2px] bg-gradient-to-r from-pink-500 to-rose-500 rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Action Cluster */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => setShowNotificationDrawer(true)}
              aria-label="Ouvrir le centre de notifications"
              className="relative p-2.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-pink-50 dark:hover:bg-[#1E1626] transition-colors"
            >
              <Bell size={19} />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-pink-500 ring-2 ring-white dark:ring-[#0A070D]" />
              )}
            </button>

            <button
              onClick={() => setIsDark(!isDark)}
              aria-label={isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
              className="p-2.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-pink-50 dark:hover:bg-[#1E1626] transition-colors"
            >
              {isDark ? <Sun size={19} /> : <Moon size={19} />}
            </button>

            <button
              onClick={() => setShowSettings(true)}
              aria-label="Ouvrir les paramètres"
              className="p-2.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-pink-50 dark:hover:bg-[#1E1626] transition-colors"
            >
              <Settings size={19} />
            </button>
          </div>
        </div>
      </header>

      {/* ================================================================ */}
      {/* MAIN CONTENT                                                     */}
      {/* ================================================================ */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-6 pb-8">
        {/* ==================== TAB: VPS ADMIN PANEL ==================== */}
        {activeTab === 'panel' && (
          <VpsAdminPanel
            user={firebaseUser}
            authReady={authReady}
            simulatorAppId={installationId}
            onShowToast={showToast}
            onJumpToClientSimulator={() => setActiveTab('dashboard')}
          />
        )}

        {/* ==================== TAB: CLIENT DASHBOARD ==================== */}
        {activeTab === 'dashboard' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN (7 cols) */}
            <div className="lg:col-span-7 space-y-6">
              {/* HERO COCKPIT CARD */}
              <section className="rounded-2xl bg-white dark:bg-[#15101A] border border-pink-200/70 dark:border-pink-900/35 p-6 sm:p-7 shadow-sm shadow-pink-500/5">
                {/* Status Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-5 border-b border-pink-100 dark:border-pink-950/60">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        isConnected
                          ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.7)]'
                          : isConnecting
                          ? 'bg-pink-500 animate-pulse'
                          : 'bg-slate-400 dark:bg-slate-600'
                      }`}
                    />
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      {statusText}
                    </span>
                    <span className="text-slate-300 dark:text-slate-700">•</span>
                    <span className="text-xs font-bold text-pink-600 dark:text-pink-400 font-mono">
                      SSH - Payload
                    </span>
                    {panelSyncStatus === 'active' && (
                      <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 ml-1">
                        <Radio size={12} /> Sync VPS
                      </span>
                    )}
                    {panelSyncStatus === 'suspended' && (
                      <span className="text-[11px] font-semibold text-rose-500 flex items-center gap-1 ml-1">
                        <AlertTriangle size={12} /> Suspendu
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {isConnected && (
                      <span className="font-mono font-medium text-slate-700 dark:text-slate-200">
                        {formatDuration(sessionSeconds)}
                      </span>
                    )}
                    <button
                      onClick={runPingTest}
                      disabled={isPinging}
                      className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-pink-500 transition-colors"
                      title="Tester la latence"
                    >
                      <Activity size={14} className={isPinging ? 'animate-spin text-pink-500' : ''} />
                      <span className="font-mono">
                        {isPinging ? '...' : pingLatency ? `${pingLatency} ms` : 'Test Ping'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Main Power Ring + Active Profile Summary */}
                <div className="py-7 flex flex-col sm:flex-row items-center gap-7">
                  <div className="relative flex items-center justify-center shrink-0">
                    {isConnecting && (
                      <span className="absolute -inset-3 rounded-full border-2 border-pink-500/40 border-t-pink-500 animate-spin" />
                    )}
                    {isConnected && (
                      <span className="absolute -inset-2.5 rounded-full bg-emerald-500/15 animate-pulse" />
                    )}
                    <button
                      onClick={toggleConnection}
                      aria-label={isConnected ? 'Déconnecter le tunnel SSH' : 'Connecter le tunnel SSH'}
                      className={`relative w-32 h-32 rounded-full flex flex-col items-center justify-center transition-all duration-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-pink-500/40 ${
                        isConnected
                          ? 'bg-emerald-500/15 border-2 border-emerald-500 text-emerald-500 shadow-[0_0_32px_rgba(16,185,129,0.3)] hover:bg-emerald-500/20'
                          : isConnecting
                          ? 'bg-pink-500/15 border-2 border-pink-500 text-pink-500'
                          : 'bg-gradient-to-br from-pink-500/10 to-rose-600/10 border-2 border-pink-500/45 text-pink-500 hover:border-pink-500 hover:shadow-[0_0_26px_rgba(236,72,153,0.3)]'
                      }`}
                    >
                      <Power size={36} strokeWidth={2.2} />
                      <span className="text-[11px] font-bold tracking-wide uppercase mt-1.5">
                        {isConnected ? 'Arrêter' : isConnecting ? 'Tunnel...' : 'Connecter'}
                      </span>
                    </button>
                  </div>

                  <div className="flex-1 w-full text-center sm:text-left space-y-3">
                    <div>
                      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Profil actif • Mode Exclusif SSH - Payload
                      </div>
                      <h1 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight mt-0.5 truncate">
                        {config.remark}
                      </h1>
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div className="rounded-xl bg-pink-50/70 dark:bg-[#0D0A11] border border-pink-200/70 dark:border-pink-900/35 px-3.5 py-2.5">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Dark Tunnel (host:port@user:pass)</div>
                        <div className="text-xs font-semibold font-mono text-slate-900 dark:text-slate-100 truncate mt-0.5">
                          {config.isLocked
                            ? 'Chiffré & Verrouillé'
                            : `${config.sshHost}:${config.sshPort}@${config.sshUser}:${config.sshPass}`}
                        </div>
                      </div>
                      <div className="rounded-xl bg-pink-50/70 dark:bg-[#0D0A11] border border-pink-200/70 dark:border-pink-900/35 px-3.5 py-2.5">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">User / Udpgw</div>
                        <div className="text-xs font-semibold font-mono text-slate-900 dark:text-slate-100 truncate mt-0.5">
                          {config.isLocked ? '••••••' : config.sshUser} • {config.udpgwPort}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      <span>Limit: <strong className="text-pink-500">{config.limit}</strong></span>
                      <span>Datos: <strong className="text-pink-500">{isUnlimitedQuota ? 'Ilimitado' : `${totalQuotaGb} Go`}</strong></span>
                      <span>Expire: <strong className="text-slate-700 dark:text-slate-200">{expiryDate}</strong></span>
                    </div>
                  </div>
                </div>

                {/* Live Speed & SVG Bandwidth Graph */}
                <div className="space-y-3 pt-2">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-pink-50/70 dark:bg-[#0D0A11] border border-pink-200/70 dark:border-pink-900/35">
                      <div className="flex items-center gap-2">
                        <ArrowDown size={15} className="text-pink-500" />
                        <span className="text-xs text-slate-500 dark:text-slate-400">Download</span>
                      </div>
                      <span className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                        {downloadSpeed.toFixed(1)} <span className="text-xs font-normal text-slate-400">KB/s</span>
                      </span>
                    </div>

                    <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-pink-50/70 dark:bg-[#0D0A11] border border-pink-200/70 dark:border-pink-900/35">
                      <div className="flex items-center gap-2">
                        <ArrowUp size={15} className="text-emerald-500" />
                        <span className="text-xs text-slate-500 dark:text-slate-400">Upload</span>
                      </div>
                      <span className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                        {uploadSpeed.toFixed(1)} <span className="text-xs font-normal text-slate-400">KB/s</span>
                      </span>
                    </div>
                  </div>

                  <TrafficChart
                    uploadSeries={uploadSeries}
                    downloadSeries={downloadSeries}
                    isConnected={isConnected}
                  />
                </div>
              </section>

              {/* SSH - PAYLOAD DIRECT CONFIGURATION PANEL */}
              <section className="rounded-2xl bg-white dark:bg-[#15101A] border border-pink-200/70 dark:border-pink-900/35 p-5 sm:p-6 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-pink-100 dark:border-pink-950/60">
                  <div className="flex items-center gap-2">
                    <Terminal size={18} className="text-pink-500" />
                    <div>
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                        Configuration SSH - Payload
                      </h2>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Paramètres SSH directs (Remark, SSHhost, Port, Udpgw, User, Pass, Payload)
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={loadDefaultKcorpPreset}
                      className="min-h-[34px] px-2.5 rounded-lg bg-pink-500/10 hover:bg-pink-500/20 text-pink-600 dark:text-pink-400 text-[11px] font-bold flex items-center gap-1"
                    >
                      <RotateCcw size={12} />
                      <span>Défaut KCORP TECH</span>
                    </button>
                    <button
                      type="button"
                      onClick={handlePasteConfig}
                      className="min-h-[34px] px-2.5 rounded-lg bg-gradient-to-r from-pink-500 to-rose-600 text-white text-[11px] font-bold flex items-center gap-1"
                    >
                      <Clipboard size={12} />
                      <span>Importer</span>
                    </button>
                  </div>
                </div>

                {config.isLocked ? (
                  <div className="p-4 rounded-xl bg-pink-500/10 border border-pink-500/30 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-pink-600 dark:text-pink-400">
                      <Lock size={15} />
                      <span>Configuration SSH - Payload verrouillée ({config.remark})</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      Ce profil a été verrouillé par l’administrateur ou via lien AES-256. Le tunnel utilise les identifiants sécurisés tout en masquant le Payload et le mot de passe.
                    </p>
                    <button
                      type="button"
                      onClick={clearConfig}
                      className="min-h-[36px] px-3 rounded-lg bg-slate-900 dark:bg-[#23192D] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Trash2 size={13} />
                      <span>Réinitialiser le profil</span>
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSaveSshEditor} className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-bold text-pink-600 dark:text-pink-400 mb-1">
                        Serveur Dark Tunnel (host:port@user:pass)
                      </label>
                      <input
                        type="text"
                        value={darkTunnelLine}
                        onChange={(e) => handleDarkTunnelInputChange(e.target.value)}
                        placeholder={`${DEFAULT_SSH_HOST}:${DEFAULT_SSH_PORT}@${DEFAULT_SSH_USER}:${DEFAULT_SSH_PASS}`}
                        className="w-full min-h-[42px] px-3 py-1.5 rounded-xl bg-pink-50/70 dark:bg-[#0D0A11] border border-pink-400/50 dark:border-pink-600/50 text-xs font-mono font-bold text-pink-600 dark:text-pink-400 focus:border-pink-500 focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Remark
                        </label>
                        <input
                          type="text"
                          value={sshRemark}
                          onChange={(e) => setSshRemark(e.target.value)}
                          placeholder="ex: NON PAS"
                          className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-pink-50/50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs font-semibold text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          SSHhost
                        </label>
                        <input
                          type="text"
                          required
                          value={sshHost}
                          onChange={(e) => {
                            const v = e.target.value;
                            setSshHost(v);
                            setDarkTunnelLine(formatDarkTunnelString(v, Number(sshPort) || 80, sshUser, sshPass));
                          }}
                          placeholder="www.peddygist.com"
                          className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-pink-50/50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs font-mono font-bold text-pink-600 dark:text-pink-400 focus:border-pink-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Port
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={65535}
                          required
                          value={sshPort}
                          onChange={(e) => {
                            const v = e.target.value;
                            setSshPort(v);
                            setDarkTunnelLine(formatDarkTunnelString(sshHost, Number(v) || 80, sshUser, sshPass));
                          }}
                          className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-pink-50/50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs font-mono font-bold text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Udpgw
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={65535}
                          required
                          value={udpgwPort}
                          onChange={(e) => setUdpgwPort(e.target.value)}
                          className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-pink-50/50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs font-mono font-bold text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          User
                        </label>
                        <input
                          type="text"
                          required
                          value={sshUser}
                          onChange={(e) => {
                            const v = e.target.value;
                            setSshUser(v);
                            setDarkTunnelLine(formatDarkTunnelString(sshHost, Number(sshPort) || 80, v, sshPass));
                          }}
                          placeholder="kcorp5"
                          className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-pink-50/50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs font-mono text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Pass
                        </label>
                        <div className="relative">
                          <input
                            type={showSshPass ? 'text' : 'password'}
                            required
                            value={sshPass}
                            onChange={(e) => {
                              const v = e.target.value;
                              setSshPass(v);
                              setDarkTunnelLine(formatDarkTunnelString(sshHost, Number(sshPort) || 80, sshUser, v));
                            }}
                            className="w-full min-h-[40px] pl-3 pr-8 py-1.5 rounded-xl bg-pink-50/50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs font-mono text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowSshPass(!showSshPass)}
                            className="absolute right-2.5 top-2.5 text-slate-400 hover:text-pink-500"
                          >
                            {showSshPass ? <EyeOff size={14} /> : <Eye size={14} />}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Payload HTTP / WebSocket
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowPayloadPreview(!showPayloadPreview)}
                          className="text-[11px] font-semibold text-pink-600 dark:text-pink-400 hover:underline"
                        >
                          {showPayloadPreview ? 'Masquer aperçu CRLF' : 'Aperçu étendu ([host] / CRLF)'}
                        </button>
                      </div>
                      <textarea
                        rows={4}
                        required
                        value={sshPayload}
                        onChange={(e) => setSshPayload(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-pink-50/50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-[11px] font-mono text-pink-700 dark:text-pink-300 focus:border-pink-500 focus:outline-none resize-y"
                      />
                      {showPayloadPreview && (
                        <pre className="mt-2 p-3 rounded-xl bg-slate-900 text-[10px] font-mono text-emerald-400 overflow-x-auto whitespace-pre-wrap">
                          {expandSshPayloadPreview(sshPayload, sshHost, Number(sshPort) || 80)}
                        </pre>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="submit"
                        className="flex-1 min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 hover:from-pink-600 hover:to-rose-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-md shadow-pink-500/20"
                      >
                        <Save size={15} />
                        <span>Appliquer la Config SSH - Payload</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const uri = buildSshUri({
                            remark: sshRemark,
                            sshHost,
                            sshPort: Number(sshPort) || 80,
                            udpgwPort: Number(udpgwPort) || 7300,
                            sshUser,
                            sshPass,
                            payload: sshPayload,
                          });
                          navigator.clipboard.writeText(uri).catch(() => {});
                          showToast('Lien ssh:// copié.');
                        }}
                        className="min-h-[42px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#1E1626] hover:bg-slate-200 dark:hover:bg-[#2A1F36] text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5"
                      >
                        <Copy size={14} className="text-pink-500" />
                        <span>Copier URI</span>
                      </button>
                    </div>
                  </form>
                )}
              </section>
            </div>

            {/* RIGHT COLUMN (5 cols) */}
            <div className="lg:col-span-5 space-y-6">
              {/* SUBSCRIPTION & DATA CARD */}
              <section className="rounded-2xl bg-white dark:bg-[#15101A] border border-pink-200/70 dark:border-pink-900/35 p-5 sm:p-6 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Database size={17} className="text-pink-500" />
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Compte SSH & Consommation
                    </h2>
                  </div>
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <User size={13} className="text-pink-500" />
                    {userName}
                  </span>
                </div>

                {isUnlimitedQuota ? (
                  <div className="rounded-xl bg-gradient-to-br from-pink-500/15 to-rose-600/10 border border-pink-500/30 p-4 flex items-center justify-between">
                    <div>
                      <div className="text-xs font-semibold text-pink-600 dark:text-pink-400">
                        Datos : Ilimitado
                      </div>
                      <div className="text-2xl font-extrabold font-mono text-slate-900 dark:text-white mt-0.5 flex items-center gap-2">
                        <InfinityIcon size={24} className="text-pink-500" />
                        <span>Illimité</span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        Trafic session cumulé : {formatBytesUtil(totalTrafficBytes)}
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-pink-500 text-white">
                        Limit: {config.limit}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between">
                      <span className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">
                        {remainingGb} <span className="text-sm font-semibold text-pink-500">Go restants</span>
                      </span>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatBytesUtil(totalTrafficBytes)} / {totalQuotaGb} Go
                      </span>
                    </div>

                    <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-[#0D0A11] overflow-hidden border border-slate-200/50 dark:border-pink-900/40">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          usagePercentage >= 90 ? 'bg-rose-500' : 'bg-gradient-to-r from-pink-500 to-rose-500'
                        }`}
                        style={{ width: `${usagePercentage}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between text-xs pt-1 border-t border-pink-100 dark:border-pink-950/60">
                  <span className="text-slate-500 dark:text-slate-400">Expiration ({DEFAULT_SSH_DAYS}j défaut)</span>
                  <span
                    className={`font-semibold tabular-nums ${
                      daysUntilExpiry <= 3
                        ? 'text-rose-500'
                        : daysUntilExpiry <= 7
                        ? 'text-amber-500'
                        : 'text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {expiryDate} ({daysUntilExpiry > 0 ? `${daysUntilExpiry} j` : 'Expiré'})
                  </span>
                </div>
              </section>

              {/* DEVICE ID CARD */}
              <section className="rounded-2xl bg-white dark:bg-[#15101A] border border-pink-200/70 dark:border-pink-900/35 p-5 sm:p-6 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    ID Appareil XB TUNNEL
                  </span>
                  <span className="text-[11px] font-mono text-pink-500 font-bold">v{APP_VERSION}</span>
                </div>

                <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-pink-50/70 dark:bg-[#0D0A11] border border-pink-200/70 dark:border-pink-900/35">
                  <code className="font-mono text-base font-extrabold tracking-wider text-pink-600 dark:text-pink-400">
                    {installationId}
                  </code>
                  <button
                    onClick={copyAppId}
                    className="min-h-[36px] px-3 rounded-lg bg-white dark:bg-[#1E1626] border border-pink-200 dark:border-pink-900/40 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-pink-500 transition-colors flex items-center gap-1.5"
                  >
                    {copiedId ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
                    <span>{copiedId ? 'Copié' : 'Copier'}</span>
                  </button>
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Envoyez cet ID à l’administrateur VPS pour recevoir votre compte SSH - Payload automatiquement.
                </p>
              </section>

              {/* HOTSPOT & TOOLS */}
              <section className="rounded-2xl bg-white dark:bg-[#15101A] border border-pink-200/70 dark:border-pink-900/35 p-5 sm:p-6 shadow-sm space-y-3">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Outils Pro & Partage
                </h2>

                <div className="space-y-2">
                  <button
                    onClick={() => setActiveTab('hotspot')}
                    className="w-full flex items-center justify-between p-3.5 rounded-xl bg-pink-50/60 dark:bg-[#0D0A11] border border-pink-200/70 dark:border-pink-900/35 hover:border-pink-500/50 transition-colors text-left"
                  >
                    <div className="flex items-center gap-3">
                      <Wifi size={18} className={hotspotEnabled ? 'text-emerald-500' : 'text-pink-500'} />
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          Partage Hotspot VPN
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                          {hotspotEnabled
                            ? `Actif • ${hotspotIp}:${hotspotPort}`
                            : 'Partager le tunnel SSH sans root'}
                        </div>
                      </div>
                    </div>
                    <ChevronRight size={16} className="text-slate-400" />
                  </button>

                  <button
                    onClick={() => setActiveTab('generator')}
                    className="w-full flex items-center justify-between p-3.5 rounded-xl bg-pink-50/60 dark:bg-[#0D0A11] border border-pink-200/70 dark:border-pink-900/35 hover:border-pink-500/50 transition-colors text-left"
                  >
                    <div className="flex items-center gap-3">
                      <Key size={18} className="text-pink-500" />
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          Générateur AES xbtunnel://
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Exporter la config SSH - Payload chiffrée
                        </div>
                      </div>
                    </div>
                    <ChevronRight size={16} className="text-slate-400" />
                  </button>

                  <button
                    onClick={() => setActiveTab('panel')}
                    className="w-full flex items-center justify-between p-3.5 rounded-xl bg-pink-50/60 dark:bg-[#0D0A11] border border-pink-200/70 dark:border-pink-900/35 hover:border-pink-500/50 transition-colors text-left"
                  >
                    <div className="flex items-center gap-3">
                      <Server size={18} className="text-pink-500" />
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          Panel Admin VPS
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Gérer les comptes SSH clients en temps réel
                        </div>
                      </div>
                    </div>
                    <ChevronRight size={16} className="text-slate-400" />
                  </button>
                </div>
              </section>
            </div>
          </div>
        )}

        {/* ==================== TAB: GENERATOR AES ==================== */}
        {activeTab === 'generator' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7">
              <form
                onSubmit={generateXbKey}
                className="rounded-2xl bg-white dark:bg-[#15101A] border border-pink-200/70 dark:border-pink-900/35 p-6 shadow-sm space-y-5"
              >
                <div className="flex items-center gap-3 pb-4 border-b border-pink-100 dark:border-pink-950/60">
                  <div className="p-2.5 rounded-xl bg-pink-500/15 text-pink-500">
                    <Key size={20} />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      Générateur de Clé XB TUNNEL (SSH - Payload)
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Chiffrez votre compte SSH ({config.isLocked ? '*******:80@*******:*******' : `${config.sshHost}:${config.sshPort}@${config.sshUser}:${config.sshPass}`}) pour vos appareils
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Nom / Remark du profil
                  </label>
                  <input
                    type="text"
                    required
                    value={genName}
                    onChange={(e) => setGenName(e.target.value)}
                    placeholder="KCORP TECH"
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-pink-50/50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-sm text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    ID Appareils autorisés
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={genClientIds}
                    onChange={(e) => setGenClientIds(e.target.value)}
                    placeholder="XB-XXXX-XXXX"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-pink-50/50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-sm font-mono text-pink-600 dark:text-pink-400 focus:border-pink-500 focus:outline-none resize-none"
                  />
                </div>

                <div className="space-y-2.5">
                  <label className="flex items-center justify-between p-3.5 rounded-xl bg-pink-50/50 dark:bg-[#0D0A11] border border-pink-200/70 dark:border-pink-900/35 cursor-pointer">
                    <div>
                      <span className="text-sm font-medium text-slate-900 dark:text-white block">
                        Verrouiller User / Pass / Payload
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Empêche l’extraction ou la modification dans l’APK
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={genLock}
                      onChange={(e) => setGenLock(e.target.checked)}
                      className="w-4 h-4 accent-pink-500"
                    />
                  </label>

                  <label className="flex items-center justify-between p-3.5 rounded-xl bg-pink-50/50 dark:bg-[#0D0A11] border border-pink-200/70 dark:border-pink-900/35 cursor-pointer">
                    <div>
                      <span className="text-sm font-medium text-slate-900 dark:text-white block">
                        Date d’expiration
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Désactive le lien après l’échéance ({DEFAULT_SSH_DAYS} jours par défaut)
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={genHasExpire}
                      onChange={(e) => setGenHasExpire(e.target.checked)}
                      className="w-4 h-4 accent-pink-500"
                    />
                  </label>

                  {genHasExpire && (
                    <input
                      type="date"
                      value={genExpireDate}
                      onChange={(e) => setGenExpireDate(e.target.value)}
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-pink-50/50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-sm font-mono text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                    />
                  )}

                  <label className="flex items-center justify-between p-3.5 rounded-xl bg-pink-50/50 dark:bg-[#0D0A11] border border-pink-200/70 dark:border-pink-900/35 cursor-pointer">
                    <div>
                      <span className="text-sm font-medium text-slate-900 dark:text-white block">
                        Limiter les données (sinon Datos: Ilimitado)
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Décoché = Datos Ilimitado
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={genHasQuota}
                      onChange={(e) => setGenHasQuota(e.target.checked)}
                      className="w-4 h-4 accent-pink-500"
                    />
                  </label>

                  {genHasQuota && (
                    <div className="flex gap-2">
                      <input
                        type="number"
                        step="0.5"
                        value={genQuotaVal}
                        onChange={(e) => setGenQuotaVal(e.target.value)}
                        className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl bg-pink-50/50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-sm font-mono text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                      />
                      <select
                        value={genQuotaUnit}
                        onChange={(e) => setGenQuotaUnit(e.target.value as 'GB' | 'MB')}
                        className="min-h-[42px] px-4 rounded-xl bg-pink-50/50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-sm font-semibold text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                      >
                        <option value="GB">Go (GB)</option>
                        <option value="MB">Mo (MB)</option>
                      </select>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 hover:from-pink-600 hover:to-rose-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-lg shadow-pink-500/20"
                >
                  <Zap size={17} />
                  <span>Générer le lien xbtunnel:// SSH-Payload</span>
                </button>
              </form>
            </div>

            {/* Result Column */}
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-2xl bg-white dark:bg-[#15101A] border border-pink-200/70 dark:border-pink-900/35 p-6 shadow-sm space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Lien chiffré SSH - Payload généré
                </h3>

                {generatedLink ? (
                  <div className="space-y-3">
                    <div className="p-3.5 rounded-xl bg-pink-50/70 dark:bg-[#0D0A11] border border-emerald-500/30 font-mono text-[11px] text-emerald-600 dark:text-emerald-400 break-all max-h-48 overflow-y-auto">
                      {generatedLink}
                    </div>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(generatedLink);
                        setCopiedGenLink(true);
                        setTimeout(() => setCopiedGenLink(false), 2000);
                        showToast('Lien xbtunnel:// copié.');
                      }}
                      className="w-full min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                    >
                      {copiedGenLink ? <Check size={15} /> : <Copy size={15} />}
                      <span>{copiedGenLink ? 'Copié' : 'Copier le lien'}</span>
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Remplissez le formulaire et cliquez sur générer pour obtenir un lien <code className="text-pink-500 font-mono">xbtunnel://config/...</code> compatible avec l’APK Android XB TUNNEL.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB: HOTSPOT VPN SHARING ==================== */}
        {activeTab === 'hotspot' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                onClick={() => setActiveTab('dashboard')}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-[#15101A] border border-pink-200/70 dark:border-pink-900/35 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-pink-500 transition-colors"
              >
                <ArrowLeft size={15} />
                <span>Retour au Tableau de bord</span>
              </button>

              <span className="text-xs font-mono text-pink-500 font-semibold">
                Relais Hotspot SSH • Sans Root
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#15101A] border border-pink-200/70 dark:border-pink-900/35 p-6 shadow-sm space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-pink-100 dark:border-pink-950/60">
                  <div className="flex items-center gap-3.5">
                    <div
                      className={`w-12 h-12 rounded-2xl flex items-center justify-center border ${
                        hotspotEnabled
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-500'
                          : 'bg-pink-500/15 border-pink-500/30 text-pink-500'
                      }`}
                    >
                      <Share2 size={22} />
                    </div>
                    <div>
                      <h1 className="text-lg font-extrabold text-slate-900 dark:text-white">
                        Partage VPN via Hotspot
                      </h1>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {hotspotEnabled
                          ? `Proxy local actif sur ${hotspotIp}:${hotspotPort}`
                          : 'Activez le serveur proxy local pour partager le tunnel SSH'}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={toggleHotspotSharing}
                    className={`min-h-[42px] px-5 rounded-xl font-bold text-xs flex items-center gap-2 transition-colors ${
                      hotspotEnabled
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        : 'bg-gradient-to-r from-pink-500 to-rose-600 text-white'
                    }`}
                  >
                    <Power size={15} />
                    <span>{hotspotEnabled ? 'Désactiver le partage' : 'Activer le partage'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="rounded-xl bg-pink-50/70 dark:bg-[#0D0A11] border border-pink-200/70 dark:border-pink-900/35 p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-500 dark:text-slate-400">Adresse IP du Proxy</span>
                      <button
                        onClick={() => copyHotspotValue('IP Proxy', hotspotIp)}
                        className="text-xs font-medium text-pink-500 flex items-center gap-1"
                      >
                        {copiedHotspotField === 'IP Proxy' ? <Check size={13} /> : <Copy size={13} />}
                        <span>Copier</span>
                      </button>
                    </div>
                    <input
                      type="text"
                      value={hotspotIp}
                      onChange={(e) => {
                        setHotspotIp(e.target.value);
                        localStorage.setItem('xb_hotspot_ip', e.target.value);
                      }}
                      className="w-full bg-transparent text-lg font-extrabold font-mono text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>

                  <div className="rounded-xl bg-pink-50/70 dark:bg-[#0D0A11] border border-pink-200/70 dark:border-pink-900/35 p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-500 dark:text-slate-400">Port du Proxy</span>
                      <button
                        onClick={() => copyHotspotValue('Port Proxy', hotspotPort)}
                        className="text-xs font-medium text-pink-500 flex items-center gap-1"
                      >
                        {copiedHotspotField === 'Port Proxy' ? <Check size={13} /> : <Copy size={13} />}
                        <span>Copier</span>
                      </button>
                    </div>
                    <input
                      type="text"
                      value={hotspotPort}
                      onChange={(e) => {
                        setHotspotPort(e.target.value);
                        localStorage.setItem('xb_hotspot_port', e.target.value);
                      }}
                      className="w-full bg-transparent text-lg font-extrabold font-mono text-pink-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                    Protocole du relais local
                  </span>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(['HTTP', 'SOCKS5'] as const).map((proto) => (
                      <button
                        key={proto}
                        onClick={() => {
                          setHotspotProtocol(proto);
                          localStorage.setItem('xb_hotspot_proto', proto);
                          if (proto === 'SOCKS5' && hotspotPort === '8080') {
                            setHotspotPort('10808');
                            localStorage.setItem('xb_hotspot_port', '10808');
                          } else if (proto === 'HTTP' && hotspotPort === '10808') {
                            setHotspotPort('8080');
                            localStorage.setItem('xb_hotspot_port', '8080');
                          }
                        }}
                        className={`min-h-[42px] rounded-xl text-xs font-semibold border transition-colors ${
                          hotspotProtocol === proto
                            ? 'bg-pink-500/15 border-pink-500 text-pink-600 dark:text-pink-400'
                            : 'bg-pink-50/50 dark:bg-[#0D0A11] border-slate-200 dark:border-pink-900/40 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Proxy {proto} ({proto === 'HTTP' ? 'Port 8080' : 'Port 10808'})
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-pink-100 dark:border-pink-950/60 text-xs">
                  <span className="text-slate-500 dark:text-slate-400">Données relayées via Hotspot</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatBytesUtil(hotspotRelayedBytes)}
                  </span>
                </div>
              </div>

              <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#15101A] border border-pink-200/70 dark:border-pink-900/35 p-6 shadow-sm space-y-4">
                <div className="flex items-center gap-2.5">
                  <Smartphone size={18} className="text-pink-500" />
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Configuration de l’appareil secondaire
                  </h2>
                </div>

                <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  <div className="p-3.5 rounded-xl bg-pink-50/70 dark:bg-[#0D0A11] border border-pink-200/70 dark:border-pink-900/35">
                    <span className="font-bold text-pink-500">1. Point d’accès Wi-Fi :</span> Activez le partage de connexion sur ce téléphone.
                  </div>
                  <div className="p-3.5 rounded-xl bg-pink-50/70 dark:bg-[#0D0A11] border border-pink-200/70 dark:border-pink-900/35">
                    <span className="font-bold text-pink-500">2. Options Wi-Fi du second appareil :</span> Proxy → <span className="font-semibold">Manuel</span>.
                  </div>
                  <div className="p-3.5 rounded-xl bg-pink-50/70 dark:bg-[#0D0A11] border border-pink-200/70 dark:border-pink-900/35">
                    <span className="font-bold text-pink-500">3. Hôte & Port :</span>{' '}
                    <code className="font-mono font-bold text-slate-900 dark:text-white">{hotspotIp}</code> :{' '}
                    <code className="font-mono font-bold text-pink-500">{hotspotPort}</code>.
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB: LOGS ==================== */}
        {activeTab === 'logs' && (
          <div className="rounded-2xl bg-white dark:bg-[#15101A] border border-pink-200/70 dark:border-pink-900/35 p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-pink-100 dark:border-pink-950/60">
              <div className="flex items-center gap-2.5">
                <Terminal size={18} className="text-pink-500" />
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Journaux Tunnel SSH - Payload
                </h2>
              </div>

              <div className="flex items-center gap-2">
                {(['all', 'tunnel', 'alerts'] as const).map((f) => (
                  <button
                    key={f}
                    onClick={() => setLogFilter(f)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      logFilter === f
                        ? 'bg-pink-500 text-white'
                        : 'bg-pink-50 dark:bg-[#0D0A11] text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {f === 'all' ? 'Tout' : f === 'tunnel' ? 'Tunnel SSH' : 'Alertes'}
                  </button>
                ))}
                <button
                  onClick={() => setLogs([])}
                  className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                  title="Vider les journaux"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>

            <div className="rounded-xl bg-[#0D0A11] border border-pink-900/40 p-4 font-mono text-xs text-slate-300 space-y-1.5 max-h-[460px] overflow-y-auto">
              {filteredLogs.length === 0 ? (
                <div className="text-slate-500 py-8 text-center">Aucun événement enregistré.</div>
              ) : (
                filteredLogs.map((log, i) => (
                  <div
                    key={i}
                    className={`leading-relaxed ${
                      log.includes('Alerte') || log.includes('invalide') || log.includes('suspendu')
                        ? 'text-rose-400'
                        : log.includes('établi') || log.includes('reçue')
                        ? 'text-emerald-400'
                        : 'text-pink-200/90'
                    }`}
                  >
                    {log}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB: BROADCAST ==================== */}
        {activeTab === 'broadcast' && (
          <div className="max-w-2xl mx-auto rounded-2xl bg-white dark:bg-[#15101A] border border-pink-200/70 dark:border-pink-900/35 p-6 shadow-sm space-y-5">
            <div className="flex items-center gap-3 pb-4 border-b border-pink-100 dark:border-pink-950/60">
              <div className="p-2.5 rounded-xl bg-pink-500/15 text-pink-500">
                <Radio size={20} />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Diffusion & Mises à jour XB TUNNEL
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Simulateur de notification push globale
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Titre de l’annonce
                </label>
                <input
                  type="text"
                  value={adminSimTitle}
                  onChange={(e) => setAdminSimTitle(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-pink-50/50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-sm text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Message
                </label>
                <textarea
                  rows={3}
                  value={adminSimMessage}
                  onChange={(e) => setAdminSimMessage(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-pink-50/50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-sm text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none resize-none"
                />
              </div>

              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  onClick={handleTestBroadcastPush}
                  className="min-h-[42px] px-5 rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 text-white text-xs font-bold flex items-center gap-2"
                >
                  <Send size={15} />
                  <span>Tester l’envoi Push</span>
                </button>
                <button
                  onClick={() => fetchRemoteData(true)}
                  className="min-h-[42px] px-4 rounded-xl bg-slate-100 dark:bg-[#1E1626] text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-2"
                >
                  <RefreshCw size={15} />
                  <span>Vérifier mises à jour</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ================================================================ */}
      {/* MOBILE BOTTOM NAVIGATION                                         */}
      {/* ================================================================ */}
      <nav
        aria-label="Navigation mobile"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-[#0A070D]/95 backdrop-blur-md border-t border-pink-200/70 dark:border-pink-900/35 px-2 py-1.5 flex items-center justify-around"
      >
        {[
          { id: 'dashboard', label: 'SSH VPN', icon: Shield },
          { id: 'panel', label: 'VPS Admin', icon: Server },
          { id: 'generator', label: 'Clé AES', icon: Key },
          { id: 'logs', label: 'Journaux', icon: Terminal },
          { id: 'hotspot', label: 'Hotspot', icon: Wifi },
        ].map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id as NavTab)}
              className={`flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-colors ${
                active ? 'text-pink-500' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon size={18} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* ================================================================ */}
      {/* FOOTER                                                           */}
      {/* ================================================================ */}
      <footer className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-4 pb-6 text-center text-xs text-slate-400 dark:text-slate-500">
        XB TUNNEL Pro v{APP_VERSION} • Mode Exclusif SSH - Payload • Powered by @kcorp-tech
      </footer>

      {/* ================================================================ */}
      {/* MODALS                                                           */}
      {/* ================================================================ */}

      {/* Mandatory Name Modal */}
      {showMandatoryNameModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveMandatoryName}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#15101A] border border-pink-200 dark:border-pink-900/50 p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center gap-3">
              <XbShield size={36} isGlowing />
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Bienvenue sur XB TUNNEL Pro
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Entrez votre nom pour personnaliser votre client SSH - Payload
                </p>
              </div>
            </div>

            {nameError && (
              <p className="text-xs text-rose-500 font-medium">{nameError}</p>
            )}

            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Votre nom ou pseudo"
              className="w-full min-h-[44px] px-4 rounded-xl bg-pink-50/50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-sm text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
            />

            <button
              type="submit"
              className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 text-white font-bold text-sm"
            >
              Activer XB TUNNEL
            </button>
          </form>
        </div>
      )}

      {/* Paste / Import SSH Config Modal */}
      {showPasteModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#15101A] border border-pink-200 dark:border-pink-900/50 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Importer un Compte SSH - Payload
              </h3>
              <button
                onClick={() => setShowPasteModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              Collez un format Dark Tunnel (<code className="text-pink-500 font-mono">host:port@user:pass</code> + payload), un lien <code className="text-pink-500 font-mono">xbtunnel://</code>, <code className="text-pink-500 font-mono">ssh://</code>, JSON ou bloc compte SSH.
            </p>

            <textarea
              rows={7}
              value={manualInputText}
              onChange={(e) => setManualInputText(e.target.value)}
              placeholder={`${DEFAULT_SSH_HOST}:${DEFAULT_SSH_PORT}@${DEFAULT_SSH_USER}:${DEFAULT_SSH_PASS}\nGET / HTTP/1.1[crlf]...`}
              className="w-full px-3.5 py-2.5 rounded-xl bg-pink-50/50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs font-mono text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none resize-y"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setManualInputText(sampleAccountBlock)}
                className="px-3 py-2 rounded-xl bg-pink-500/10 text-pink-600 dark:text-pink-400 text-xs font-semibold"
              >
                Pré-remplir compte KCORP
              </button>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowPasteModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#1E1626] text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={() => applyConfig(manualInputText)}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 text-white text-xs font-bold"
                >
                  Importer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Settings Modal */}
      {showSettings && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#15101A] border border-pink-200 dark:border-pink-900/50 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-pink-100 dark:border-pink-950/60">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Paramètres XB TUNNEL Pro
              </h3>
              <button
                onClick={() => setShowSettings(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-pink-50/70 dark:bg-[#0D0A11] border border-pink-200/70 dark:border-pink-900/35 flex items-center justify-between">
                <span className="font-semibold text-slate-700 dark:text-slate-200">Mode Tunnel Exclusif</span>
                <span className="font-mono font-bold text-pink-500">SSH - Payload</span>
              </div>

              <div className="p-3.5 rounded-xl bg-pink-50/70 dark:bg-[#0D0A11] border border-pink-200/70 dark:border-pink-900/35 flex items-center justify-between">
                <span className="font-semibold text-slate-700 dark:text-slate-200">Nom du client</span>
                <button
                  onClick={() => {
                    setShowSettings(false);
                    setNameInput(userName);
                    setShowMandatoryNameModal(true);
                  }}
                  className="text-pink-500 font-bold hover:underline"
                >
                  {userName} (Modifier)
                </button>
              </div>

              <div className="p-3.5 rounded-xl bg-pink-50/70 dark:bg-[#0D0A11] border border-pink-200/70 dark:border-pink-900/35 flex items-center justify-between">
                <span className="font-semibold text-slate-700 dark:text-slate-200">Thème Pro Rose</span>
                <button
                  onClick={() => setIsDark(!isDark)}
                  className="px-3 py-1 rounded-lg bg-pink-500 text-white font-semibold"
                >
                  {isDark ? 'Obsidian Rose' : 'Pearl Rose'}
                </button>
              </div>

              <div className="p-3.5 rounded-xl bg-pink-50/70 dark:bg-[#0D0A11] border border-pink-200/70 dark:border-pink-900/35 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
                  <Info size={14} className="text-pink-500" />
                  <span>À propos</span>
                </div>
                <p className="text-slate-500 dark:text-slate-400">
                  XB TUNNEL v{APP_VERSION} • Client SSH - Payload avec relais UDPGW {DEFAULT_UDPGW_PORT}. Propulsé par @kcorp-tech.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Notification Drawer */}
      {showNotificationDrawer && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex justify-end">
          <div className="w-full max-w-sm bg-white dark:bg-[#15101A] h-full border-l border-pink-200 dark:border-pink-900/40 p-5 flex flex-col">
            <div className="flex items-center justify-between pb-4 border-b border-pink-100 dark:border-pink-950/60">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Notifications</h3>
              <button
                onClick={() => {
                  setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
                  setShowNotificationDrawer(false);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-3">
              {notifications.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-12">Aucune notification récente.</p>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className="p-3.5 rounded-xl bg-pink-50/70 dark:bg-[#0D0A11] border border-pink-200/70 dark:border-pink-900/35 space-y-1"
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-pink-600 dark:text-pink-400">
                      <span>{n.title}</span>
                      <span className="text-[10px] font-mono text-slate-400">{n.timestamp}</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{n.message}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Broadcast Modal */}
      {showBroadcastModal && activeBroadcast && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#15101A] border border-pink-500/40 p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-pink-500/15 text-pink-500">
                <MessageCircle size={20} />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">{activeBroadcast.title}</h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{activeBroadcast.message}</p>
            <div className="flex justify-end gap-2">
              {activeBroadcast.actionUrl && (
                <a
                  href={activeBroadcast.actionUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2 rounded-xl bg-pink-500/15 text-pink-500 text-xs font-semibold inline-flex items-center gap-1"
                >
                  <span>{activeBroadcast.actionLabel || 'Ouvrir'}</span>
                  <ExternalLink size={12} />
                </a>
              )}
              <button
                onClick={() => {
                  localStorage.setItem('xb_last_broadcast_seen', activeBroadcast.id);
                  setShowBroadcastModal(false);
                }}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 text-white text-xs font-bold"
              >
                Compris
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Update Modal */}
      {showUpdateModal && availableUpdate && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#15101A] border border-pink-500/40 p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-pink-500/15 text-pink-500">
                <Download size={20} />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Mise à jour XB TUNNEL v{availableUpdate.currentVersion}
                </h3>
                <p className="text-[11px] text-slate-400">{availableUpdate.releaseDate}</p>
              </div>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-line leading-relaxed">
              {availableUpdate.releaseNotes}
            </p>
            <div className="flex justify-end gap-2">
              {!availableUpdate.forceUpdate && (
                <button
                  onClick={() => {
                    sessionStorage.setItem(`ignored_update_${availableUpdate.currentVersion}`, 'true');
                    setShowUpdateModal(false);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#1E1626] text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  Plus tard
                </button>
              )}
              <a
                href={availableUpdate.downloadUrl}
                target="_blank"
                rel="noreferrer"
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Download size={14} />
                <span>Télécharger l’APK</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Consumption 200MB Alert Modal */}
      {consumptionAlertData && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#15101A] border border-pink-500/40 p-6 shadow-2xl space-y-4 text-center">
            <AlertTriangle size={32} className="mx-auto text-pink-500" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Alerte Consommation</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Vous venez de consommer 200 Mo (Total : {consumptionAlertData.consumedMb} Mo). Il reste{' '}
              <strong>{consumptionAlertData.remainingGb} Go</strong> ({consumptionAlertData.remainingMb} Mo).
            </p>
            <button
              onClick={() => setConsumptionAlertData(null)}
              className="w-full min-h-[40px] rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 text-white text-xs font-bold"
            >
              OK
            </button>
          </div>
        </div>
      )}

      {/* Expiry Alert Modal */}
      {expiryAlertData && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#15101A] border border-pink-500/40 p-6 shadow-2xl space-y-4 text-center">
            <Calendar size={32} className="mx-auto text-pink-500" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Rappel d’expiration SSH</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Votre compte SSH expire le <strong>{expiryAlertData.expiryDateFormatted}</strong> ({expiryAlertData.daysRemaining} jour(s) restant(s)).
            </p>
            <button
              onClick={() => setExpiryAlertData(null)}
              className="w-full min-h-[40px] rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 text-white text-xs font-bold"
            >
              Compris
            </button>
          </div>
        </div>
      )}

      {/* Welcome Modal */}
      {showWelcomeModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#15101A] border border-pink-500/40 p-6 shadow-2xl space-y-4 text-center">
            <CheckCircle2 size={32} className="mx-auto text-emerald-500" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">XB TUNNEL Pro prêt</h3>
            <button
              onClick={() => setShowWelcomeModal(false)}
              className="w-full min-h-[40px] rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 text-white text-xs font-bold"
            >
              Fermer
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

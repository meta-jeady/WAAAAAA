import React, { useEffect, useMemo, useState } from 'react';
import { User, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  Check,
  Copy,
  Database,
  Edit3,
  Globe,
  Infinity as InfinityIcon,
  Key,
  Lock,
  LogIn,
  LogOut,
  PauseCircle,
  PlayCircle,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Server,
  Shield,
  ShieldCheck,
  Smartphone,
  Terminal,
  Trash2,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  addDaysIso,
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
  formatBytes,
  isValidAppId,
} from '../utils/ssh';

export interface VpnClientRecord {
  clientId: string;
  clientName: string;
  remark: string;
  sshHost: string;
  sshPort: number;
  udpgwPort: number;
  sshUser: string;
  sshPass: string;
  payload: string;
  maxConnections: number;
  quotaGb: number;
  quotaBytes: number;
  consumedBytes: number;
  expireDate: string;
  status: 'active' | 'suspended';
  locked: boolean;
  usageKey: string;
  configRevision: number;
  ownerUid: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

interface VpsAdminPanelProps {
  user: User | null;
  authReady: boolean;
  simulatorAppId: string;
  onShowToast: (msg: string) => void;
  onJumpToClientSimulator: () => void;
}

const ADMIN_EMAIL = 'djiogojunior3@gmail.com';
const ADMIN_EMAILS = ['djiogojunior3@gmail.com', 'djiogofoyet@gmail.com'];

export const VpsAdminPanel: React.FC<VpsAdminPanelProps> = ({
  user,
  authReady,
  simulatorAppId,
  onShowToast,
  onJumpToClientSimulator,
}) => {
  const [isAdminVerified, setIsAdminVerified] = useState<boolean>(false);
  const [checkingAdmin, setCheckingAdmin] = useState<boolean>(true);
  const [signingIn, setSigningIn] = useState<boolean>(false);

  // Global VPS SSH-Payload default settings
  const [defaultRemark, setDefaultRemark] = useState<string>(DEFAULT_SSH_REMARK);
  const [defaultSshHost, setDefaultSshHost] = useState<string>(DEFAULT_SSH_HOST);
  const [defaultSshPort, setDefaultSshPort] = useState<number>(DEFAULT_SSH_PORT);
  const [defaultUdpgwPort, setDefaultUdpgwPort] = useState<number>(DEFAULT_UDPGW_PORT);
  const [defaultSshUser, setDefaultSshUser] = useState<string>(DEFAULT_SSH_USER);
  const [defaultSshPass, setDefaultSshPass] = useState<string>(DEFAULT_SSH_PASS);
  const [defaultPayload, setDefaultPayload] = useState<string>(DEFAULT_SSH_PAYLOAD);
  const [defaultExpiryDays, setDefaultExpiryDays] = useState<number>(DEFAULT_SSH_DAYS);
  const [savingSettings, setSavingSettings] = useState<boolean>(false);

  // Client provisioning form state
  const [clientIdInput, setClientIdInput] = useState<string>('');
  const [clientNameInput, setClientNameInput] = useState<string>('');
  const [isUnlimitedInput, setIsUnlimitedInput] = useState<boolean>(true);
  const [quotaGbInput, setQuotaGbInput] = useState<string>('5');
  const [remarkInput, setRemarkInput] = useState<string>(DEFAULT_SSH_REMARK);
  const [sshHostInput, setSshHostInput] = useState<string>(DEFAULT_SSH_HOST);
  const [sshPortInput, setSshPortInput] = useState<number>(DEFAULT_SSH_PORT);
  const [udpgwPortInput, setUdpgwPortInput] = useState<number>(DEFAULT_UDPGW_PORT);
  const [sshUserInput, setSshUserInput] = useState<string>(DEFAULT_SSH_USER);
  const [sshPassInput, setSshPassInput] = useState<string>(DEFAULT_SSH_PASS);
  const [payloadInput, setPayloadInput] = useState<string>(DEFAULT_SSH_PAYLOAD);
  const [maxConnectionsInput, setMaxConnectionsInput] = useState<number>(DEFAULT_SSH_LIMIT);
  const [expireDaysInput, setExpireDaysInput] = useState<number>(DEFAULT_SSH_DAYS);
  const [lockConfigInput, setLockConfigInput] = useState<boolean>(false);
  const [touchedClientSsh, setTouchedClientSsh] = useState<boolean>(false);
  const [submittingClient, setSubmittingClient] = useState<boolean>(false);
  const [formError, setFormError] = useState<string>('');

  // Live clients list
  const [clients, setClients] = useState<VpnClientRecord[]>([]);
  const [loadingClients, setLoadingClients] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Edit modal state
  const [editingClient, setEditingClient] = useState<VpnClientRecord | null>(null);
  const [editName, setEditName] = useState<string>('');
  const [editRemark, setEditRemark] = useState<string>('');
  const [editSshHost, setEditSshHost] = useState<string>('');
  const [editSshPort, setEditSshPort] = useState<number>(80);
  const [editUdpgwPort, setEditUdpgwPort] = useState<number>(7300);
  const [editSshUser, setEditSshUser] = useState<string>('');
  const [editSshPass, setEditSshPass] = useState<string>('');
  const [editPayload, setEditPayload] = useState<string>('');
  const [editMaxConnections, setEditMaxConnections] = useState<number>(1);
  const [editUnlimited, setEditUnlimited] = useState<boolean>(true);
  const [editQuotaGb, setEditQuotaGb] = useState<string>('5');
  const [editExpireDate, setEditExpireDate] = useState<string>('');
  const [editLocked, setEditLocked] = useState<boolean>(false);
  const [editResetUsage, setEditResetUsage] = useState<boolean>(false);
  const [savingEdit, setSavingEdit] = useState<boolean>(false);

  // Verify admin privileges once auth state resolves
  useEffect(() => {
    let active = true;
    const verifyRole = async () => {
      if (!authReady) return;
      if (!user) {
        if (active) {
          setIsAdminVerified(false);
          setCheckingAdmin(false);
        }
        return;
      }

      setCheckingAdmin(true);
      if (user.emailVerified && user.email && ADMIN_EMAILS.includes(user.email)) {
        if (active) {
          setIsAdminVerified(true);
          setCheckingAdmin(false);
        }
        return;
      }

      try {
        const adminDoc = await getDoc(doc(db, 'admins', user.uid));
        if (active) {
          setIsAdminVerified(user.emailVerified && adminDoc.exists());
          setCheckingAdmin(false);
        }
      } catch {
        if (active) {
          setIsAdminVerified(false);
          setCheckingAdmin(false);
        }
      }
    };

    verifyRole();
    return () => {
      active = false;
    };
  }, [user, authReady]);

  // Listen to VPS Settings & Clients list in real time when admin is authenticated
  useEffect(() => {
    if (!authReady || !user || !isAdminVerified) {
      setClients([]);
      return;
    }

    setLoadingClients(true);

    const settingsRef = doc(db, 'vps_settings', 'default');
    const unsubSettings = onSnapshot(
      settingsRef,
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          if (typeof d.defaultRemark === 'string' && d.defaultRemark.trim()) {
            setDefaultRemark(d.defaultRemark);
            if (!touchedClientSsh) setRemarkInput(d.defaultRemark);
          }
          if (typeof d.defaultSshHost === 'string' && d.defaultSshHost.trim()) {
            setDefaultSshHost(d.defaultSshHost);
            if (!touchedClientSsh) setSshHostInput(d.defaultSshHost);
          }
          if (typeof d.defaultSshPort === 'number' && d.defaultSshPort > 0) {
            setDefaultSshPort(d.defaultSshPort);
            if (!touchedClientSsh) setSshPortInput(d.defaultSshPort);
          }
          if (typeof d.defaultUdpgwPort === 'number' && d.defaultUdpgwPort >= 0) {
            setDefaultUdpgwPort(d.defaultUdpgwPort);
            if (!touchedClientSsh) setUdpgwPortInput(d.defaultUdpgwPort);
          }
          if (typeof d.defaultSshUser === 'string' && d.defaultSshUser.trim()) {
            setDefaultSshUser(d.defaultSshUser);
            if (!touchedClientSsh) setSshUserInput(d.defaultSshUser);
          }
          if (typeof d.defaultSshPass === 'string' && d.defaultSshPass.trim()) {
            setDefaultSshPass(d.defaultSshPass);
            if (!touchedClientSsh) setSshPassInput(d.defaultSshPass);
          }
          if (typeof d.defaultPayload === 'string' && d.defaultPayload.trim()) {
            setDefaultPayload(d.defaultPayload);
            if (!touchedClientSsh) setPayloadInput(d.defaultPayload);
          }
          if (typeof d.defaultExpiryDays === 'number' && d.defaultExpiryDays > 0) {
            setDefaultExpiryDays(d.defaultExpiryDays);
          }
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, 'vps_settings/default');
      }
    );

    const clientsQuery = query(collection(db, 'vpn_clients'), orderBy('updatedAt', 'desc'));
    const unsubClients = onSnapshot(
      clientsQuery,
      (snapshot) => {
        const list: VpnClientRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            clientId: String(data.clientId || d.id),
            clientName: String(data.clientName || ''),
            remark: String(data.remark || DEFAULT_SSH_REMARK),
            sshHost: String(data.sshHost || DEFAULT_SSH_HOST),
            sshPort: Number(data.sshPort || DEFAULT_SSH_PORT),
            udpgwPort: Number(data.udpgwPort ?? DEFAULT_UDPGW_PORT),
            sshUser: String(data.sshUser || DEFAULT_SSH_USER),
            sshPass: String(data.sshPass || DEFAULT_SSH_PASS),
            payload: String(data.payload || DEFAULT_SSH_PAYLOAD),
            maxConnections: Number(data.maxConnections || DEFAULT_SSH_LIMIT),
            quotaGb: Number(data.quotaGb || 0),
            quotaBytes: Number(data.quotaBytes || 0),
            consumedBytes: Number(data.consumedBytes || 0),
            expireDate: String(data.expireDate || ''),
            status: data.status === 'suspended' ? 'suspended' : 'active',
            locked: Boolean(data.locked),
            usageKey: String(data.usageKey || ''),
            configRevision: Number(data.configRevision || 1),
            ownerUid: String(data.ownerUid || ''),
            createdAt: data.createdAt || null,
            updatedAt: data.updatedAt || null,
          };
        });
        setClients(list);
        setLoadingClients(false);
      },
      (err) => {
        setLoadingClients(false);
        handleFirestoreError(err, OperationType.LIST, 'vpn_clients');
      }
    );

    return () => {
      unsubSettings();
      unsubClients();
    };
  }, [authReady, user, isAdminVerified, touchedClientSsh]);

  const compiledPreviewSshUri = useMemo(
    () =>
      buildSshUri({
        remark: defaultRemark,
        sshHost: defaultSshHost,
        sshPort: defaultSshPort,
        udpgwPort: defaultUdpgwPort,
        sshUser: defaultSshUser,
        sshPass: defaultSshPass,
        payload: defaultPayload,
      }),
    [defaultRemark, defaultSshHost, defaultSshPort, defaultUdpgwPort, defaultSshUser, defaultSshPass, defaultPayload]
  );

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
      onShowToast('Connexion administrateur XB TUNNEL réussie.');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Échec de connexion Google.';
      onShowToast(`Connexion annulée ou refusée : ${msg}`);
    } finally {
      setSigningIn(false);
    }
  };

  const handleSaveVpsSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const remark = defaultRemark.trim() || DEFAULT_SSH_REMARK;
    const sshHost = defaultSshHost.trim();
    const sshPort = Math.max(1, Math.min(65535, Math.round(Number(defaultSshPort) || 80)));
    const udpgwPort = Math.max(0, Math.min(65535, Math.round(Number(defaultUdpgwPort) || 7300)));
    const sshUser = defaultSshUser.trim();
    const sshPass = defaultSshPass.trim();
    const payload = defaultPayload.trim();

    if (!sshHost || sshHost.length > 255) {
      onShowToast('Veuillez saisir un SSHhost valide.');
      return;
    }
    if (!sshUser || !sshPass) {
      onShowToast('Veuillez saisir un User et Pass SSH valides.');
      return;
    }
    if (payload.length < 5 || payload.length > 4000) {
      onShowToast('Le Payload doit contenir entre 5 et 4000 caractères.');
      return;
    }

    setSavingSettings(true);
    const path = 'vps_settings/default';
    try {
      await setDoc(doc(db, 'vps_settings', 'default'), {
        defaultRemark: remark.slice(0, 80),
        defaultSshHost: sshHost,
        defaultSshPort: sshPort,
        defaultUdpgwPort: udpgwPort,
        defaultSshUser: sshUser.slice(0, 80),
        defaultSshPass: sshPass.slice(0, 128),
        defaultPayload: payload,
        defaultExpiryDays: Math.max(1, Math.min(3650, Math.round(defaultExpiryDays || DEFAULT_SSH_DAYS))),
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      if (!touchedClientSsh) {
        setRemarkInput(remark);
        setSshHostInput(sshHost);
        setSshPortInput(sshPort);
        setUdpgwPortInput(udpgwPort);
        setSshUserInput(sshUser);
        setSshPassInput(sshPass);
        setPayloadInput(payload);
      }
      onShowToast(`Défauts SSH-Payload enregistrés (${remark} • ${sshHost}:${sshPort}).`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    } finally {
      setSavingSettings(false);
    }
  };

  const resetClientFormDefaults = () => {
    setTouchedClientSsh(false);
    setRemarkInput(defaultRemark || DEFAULT_SSH_REMARK);
    setSshHostInput(defaultSshHost || DEFAULT_SSH_HOST);
    setSshPortInput(defaultSshPort || DEFAULT_SSH_PORT);
    setUdpgwPortInput(defaultUdpgwPort || DEFAULT_UDPGW_PORT);
    setSshUserInput(defaultSshUser || DEFAULT_SSH_USER);
    setSshPassInput(defaultSshPass || DEFAULT_SSH_PASS);
    setPayloadInput(defaultPayload || DEFAULT_SSH_PAYLOAD);
    setMaxConnectionsInput(DEFAULT_SSH_LIMIT);
    setExpireDaysInput(DEFAULT_SSH_DAYS);
    setIsUnlimitedInput(true);
    onShowToast('Valeurs par défaut KCORP TECH chargées.');
  };

  const handleCreateOrPushClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFormError('');

    const cleanId = clientIdInput.trim().toUpperCase();
    const cleanName = clientNameInput.trim();
    const cleanRemark = (remarkInput || defaultRemark || DEFAULT_SSH_REMARK).trim();
    const cleanHost = (sshHostInput || defaultSshHost).trim();
    const cleanPort = Math.max(1, Math.min(65535, Math.round(Number(sshPortInput) || 80)));
    const cleanUdpgw = Math.max(0, Math.min(65535, Math.round(Number(udpgwPortInput) || 7300)));
    const cleanUser = sshUserInput.trim();
    const cleanPass = sshPassInput.trim();
    const cleanPayload = payloadInput.trim();
    const cleanLimit = Math.max(1, Math.min(100, Math.round(Number(maxConnectionsInput) || 1)));
    const quotaNum = isUnlimitedInput ? 0 : parseFloat(quotaGbInput.replace(',', '.'));

    if (!isValidAppId(cleanId)) {
      setFormError("L'ID de l'App doit respecter le format XB-XXXX-XXXX (ou OR-XXXX-XXXX).");
      return;
    }
    if (cleanName.length < 2 || cleanName.length > 80) {
      setFormError('Le nom du client doit contenir entre 2 et 80 caractères.');
      return;
    }
    if (!cleanHost || cleanHost.length > 255) {
      setFormError('Veuillez définir un SSHhost valide.');
      return;
    }
    if (!cleanUser || !cleanPass) {
      setFormError('Veuillez saisir un User et Pass SSH.');
      return;
    }
    if (cleanPayload.length < 5 || cleanPayload.length > 4000) {
      setFormError('Le Payload HTTP/SSH doit contenir entre 5 et 4000 caractères.');
      return;
    }
    if (!isUnlimitedInput && (isNaN(quotaNum) || quotaNum <= 0 || quotaNum > 100000)) {
      setFormError('Veuillez saisir un nombre de Giga valide (> 0) ou choisir Ilimitado.');
      return;
    }

    const quotaBytes = isUnlimitedInput ? 0 : Math.round(quotaNum * 1024 * 1024 * 1024);
    const expireDate = addDaysIso(expireDaysInput || defaultExpiryDays);

    setSubmittingClient(true);
    const docPath = `vpn_clients/${cleanId}`;
    try {
      const existingSnap = await getDoc(doc(db, 'vpn_clients', cleanId));

      if (existingSnap.exists()) {
        const prev = existingSnap.data();
        const nextRev = Number(prev.configRevision || 1) + 1;
        await updateDoc(doc(db, 'vpn_clients', cleanId), {
          clientName: cleanName,
          remark: cleanRemark.slice(0, 80),
          sshHost: cleanHost,
          sshPort: cleanPort,
          udpgwPort: cleanUdpgw,
          sshUser: cleanUser.slice(0, 80),
          sshPass: cleanPass.slice(0, 128),
          payload: cleanPayload,
          maxConnections: cleanLimit,
          quotaGb: quotaNum,
          quotaBytes,
          consumedBytes: Number(prev.consumedBytes || 0),
          expireDate,
          status: 'active',
          locked: lockConfigInput,
          usageKey: String(prev.usageKey || `uk_${cleanId}_${Date.now()}`),
          configRevision: nextRev,
          updatedAt: serverTimestamp(),
        });
        onShowToast(`Compte SSH ${cleanName} (${cleanId}) mis à jour en temps réel (rev #${nextRev}).`);
      } else {
        await setDoc(doc(db, 'vpn_clients', cleanId), {
          clientId: cleanId,
          clientName: cleanName,
          remark: cleanRemark.slice(0, 80),
          sshHost: cleanHost,
          sshPort: cleanPort,
          udpgwPort: cleanUdpgw,
          sshUser: cleanUser.slice(0, 80),
          sshPass: cleanPass.slice(0, 128),
          payload: cleanPayload,
          maxConnections: cleanLimit,
          quotaGb: quotaNum,
          quotaBytes,
          consumedBytes: 0,
          expireDate,
          status: 'active',
          locked: lockConfigInput,
          usageKey: `uk_${cleanId.replace(/[^A-Z0-9]/g, '')}_${Date.now().toString(36)}`,
          configRevision: 1,
          ownerUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        onShowToast(
          `SSH - Payload envoyé en temps réel à ${cleanName} (${cleanId} • ${
            isUnlimitedInput ? 'Ilimitado' : `${quotaNum} Go`
          }).`
        );
      }

      setClientIdInput('');
      setClientNameInput('');
      setTouchedClientSsh(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, docPath);
    } finally {
      setSubmittingClient(false);
    }
  };

  const handleToggleClientStatus = async (client: VpnClientRecord) => {
    const nextStatus = client.status === 'active' ? 'suspended' : 'active';
    const docPath = `vpn_clients/${client.clientId}`;
    try {
      await updateDoc(doc(db, 'vpn_clients', client.clientId), {
        status: nextStatus,
        configRevision: client.configRevision + 1,
        updatedAt: serverTimestamp(),
      });
      onShowToast(
        nextStatus === 'active'
          ? `Accès SSH réactivé pour ${client.clientName} (${client.clientId}).`
          : `Client ${client.clientName} (${client.clientId}) suspendu en temps réel.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, docPath);
    }
  };

  const handleSetUnlimited = async (client: VpnClientRecord) => {
    const docPath = `vpn_clients/${client.clientId}`;
    try {
      await updateDoc(doc(db, 'vpn_clients', client.clientId), {
        clientName: client.clientName,
        remark: client.remark,
        sshHost: client.sshHost,
        sshPort: client.sshPort,
        udpgwPort: client.udpgwPort,
        sshUser: client.sshUser,
        sshPass: client.sshPass,
        payload: client.payload,
        maxConnections: client.maxConnections,
        quotaGb: 0,
        quotaBytes: 0,
        consumedBytes: client.consumedBytes,
        expireDate: client.expireDate,
        status: 'active',
        locked: client.locked,
        usageKey: client.usageKey,
        configRevision: client.configRevision + 1,
        updatedAt: serverTimestamp(),
      });
      onShowToast(`${client.clientName} passé en Datos: Ilimitado.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, docPath);
    }
  };

  const handleQuickAdd5Gb = async (client: VpnClientRecord) => {
    const nextGb = client.quotaGb <= 0 ? 5 : Number((client.quotaGb + 5).toFixed(2));
    const nextBytes = Math.round(nextGb * 1024 * 1024 * 1024);
    const docPath = `vpn_clients/${client.clientId}`;
    try {
      await updateDoc(doc(db, 'vpn_clients', client.clientId), {
        clientName: client.clientName,
        remark: client.remark,
        sshHost: client.sshHost,
        sshPort: client.sshPort,
        udpgwPort: client.udpgwPort,
        sshUser: client.sshUser,
        sshPass: client.sshPass,
        payload: client.payload,
        maxConnections: client.maxConnections,
        quotaGb: nextGb,
        quotaBytes: nextBytes,
        consumedBytes: client.consumedBytes,
        expireDate: client.expireDate,
        status: 'active',
        locked: client.locked,
        usageKey: client.usageKey,
        configRevision: client.configRevision + 1,
        updatedAt: serverTimestamp(),
      });
      onShowToast(`+5 Go ajoutés à ${client.clientName} (Total : ${nextGb} Go).`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, docPath);
    }
  };

  const openEditModal = (client: VpnClientRecord) => {
    setEditingClient(client);
    setEditName(client.clientName);
    setEditRemark(client.remark);
    setEditSshHost(client.sshHost);
    setEditSshPort(client.sshPort);
    setEditUdpgwPort(client.udpgwPort);
    setEditSshUser(client.sshUser);
    setEditSshPass(client.sshPass);
    setEditPayload(client.payload);
    setEditMaxConnections(client.maxConnections);
    setEditUnlimited(client.quotaGb <= 0 || client.quotaBytes <= 0);
    setEditQuotaGb(client.quotaGb > 0 ? String(client.quotaGb) : '5');
    setEditExpireDate(client.expireDate);
    setEditLocked(client.locked);
    setEditResetUsage(false);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClient) return;

    const cleanName = editName.trim();
    const cleanRemark = (editRemark || DEFAULT_SSH_REMARK).trim();
    const cleanHost = editSshHost.trim();
    const cleanPort = Math.max(1, Math.min(65535, Math.round(Number(editSshPort) || 80)));
    const cleanUdpgw = Math.max(0, Math.min(65535, Math.round(Number(editUdpgwPort) || 7300)));
    const cleanUser = editSshUser.trim();
    const cleanPass = editSshPass.trim();
    const cleanPayload = editPayload.trim();
    const cleanLimit = Math.max(1, Math.min(100, Math.round(Number(editMaxConnections) || 1)));
    const quotaNum = editUnlimited ? 0 : parseFloat(editQuotaGb.replace(',', '.'));

    if (
      cleanName.length < 2 ||
      !cleanHost ||
      !cleanUser ||
      !cleanPass ||
      cleanPayload.length < 5 ||
      !editExpireDate ||
      (!editUnlimited && (isNaN(quotaNum) || quotaNum <= 0))
    ) {
      onShowToast('Veuillez vérifier les champs SSH - Payload.');
      return;
    }

    setSavingEdit(true);
    const docPath = `vpn_clients/${editingClient.clientId}`;
    try {
      const nextUsageKey = editResetUsage
        ? `uk_${editingClient.clientId.replace(/[^A-Z0-9]/g, '')}_${Date.now().toString(36)}`
        : editingClient.usageKey;

      await updateDoc(doc(db, 'vpn_clients', editingClient.clientId), {
        clientName: cleanName,
        remark: cleanRemark.slice(0, 80),
        sshHost: cleanHost,
        sshPort: cleanPort,
        udpgwPort: cleanUdpgw,
        sshUser: cleanUser.slice(0, 80),
        sshPass: cleanPass.slice(0, 128),
        payload: cleanPayload,
        maxConnections: cleanLimit,
        quotaGb: quotaNum,
        quotaBytes: editUnlimited ? 0 : Math.round(quotaNum * 1024 * 1024 * 1024),
        consumedBytes: editResetUsage ? 0 : editingClient.consumedBytes,
        expireDate: editExpireDate,
        status: editingClient.status,
        locked: editLocked,
        usageKey: nextUsageKey,
        configRevision: editingClient.configRevision + 1,
        updatedAt: serverTimestamp(),
      });
      onShowToast(`Profil SSH ${cleanName} mis à jour et poussé vers l'APK.`);
      setEditingClient(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, docPath);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteClient = async (clientId: string) => {
    const docPath = `vpn_clients/${clientId}`;
    try {
      await deleteDoc(doc(db, 'vpn_clients', clientId));
      setConfirmDeleteId(null);
      onShowToast(`Client ${clientId} révoqué et supprimé du Panel.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, docPath);
    }
  };

  const copyText = (key: string, value: string, label: string) => {
    navigator.clipboard.writeText(value).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1800);
    onShowToast(`${label} copié.`);
  };

  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return clients.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.clientId.toLowerCase().includes(q) ||
        c.clientName.toLowerCase().includes(q) ||
        c.remark.toLowerCase().includes(q) ||
        c.sshHost.toLowerCase().includes(q) ||
        c.sshUser.toLowerCase().includes(q)
      );
    });
  }, [clients, searchQuery, statusFilter]);

  const stats = useMemo(() => {
    const activeCount = clients.filter((c) => c.status === 'active').length;
    const suspendedCount = clients.filter((c) => c.status === 'suspended').length;
    const unlimitedCount = clients.filter((c) => c.quotaGb <= 0 || c.quotaBytes <= 0).length;
    return {
      total: clients.length,
      activeCount,
      suspendedCount,
      unlimitedCount,
    };
  }, [clients]);

  if (!authReady || checkingAdmin) {
    return (
      <div className="max-w-md mx-auto rounded-2xl bg-white dark:bg-[#15101A] border border-pink-200 dark:border-pink-900/40 p-8 text-center space-y-4">
        <RefreshCw size={28} className="mx-auto text-pink-500 animate-spin" />
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
          Vérification de la session administrateur XB TUNNEL...
        </p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-lg mx-auto rounded-3xl bg-white dark:bg-[#15101A] border border-pink-200/80 dark:border-pink-900/40 p-7 shadow-lg shadow-pink-500/5 space-y-6 text-center">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-pink-500/20 to-rose-600/20 border border-pink-500/30 text-pink-500 flex items-center justify-center">
          <Server size={26} />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Panel Admin VPS • XB TUNNEL Pro
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-sm mx-auto">
            Connectez-vous pour configurer vos comptes <strong className="text-pink-500">SSH - Payload</strong>, gérer le serveur ({DEFAULT_SSH_HOST}), définir les limites ou Datos Ilimitado et synchroniser les APK Android en temps réel.
          </p>
        </div>

        <div className="rounded-2xl bg-pink-50/70 dark:bg-[#0D0A11] border border-pink-200/70 dark:border-pink-900/40 p-4 text-left space-y-2 text-xs text-slate-600 dark:text-slate-300">
          <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Zap size={14} className="text-pink-500" />
            Mode Exclusif SSH - Payload :
          </div>
          <p>1. L’utilisateur vous transmet son ID App (<code className="font-mono text-pink-500">XB-XXXX-XXXX</code>).</p>
          <p>2. Configurez Remark, SSHhost, Port, Udpgw, User, Pass & Payload.</p>
          <p>3. L’APK Android reçoit la config et ouvre le vrai tunnel VPN SSH.</p>
        </div>

        <div className="space-y-2.5">
          <button
            onClick={handleGoogleSignIn}
            disabled={signingIn}
            className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 hover:from-pink-600 hover:to-rose-700 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-lg shadow-pink-500/25"
          >
            <LogIn size={17} />
            <span>{signingIn ? 'Connexion en cours...' : 'Se connecter au Panel Admin'}</span>
          </button>
          <button
            onClick={onJumpToClientSimulator}
            className="w-full min-h-[42px] rounded-xl bg-slate-100 dark:bg-[#1E1626] hover:bg-slate-200 dark:hover:bg-[#271C32] text-slate-700 dark:text-slate-200 font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
          >
            <Smartphone size={15} className="text-pink-500" />
            <span>Ouvrir l’App Client SSH - Payload</span>
          </button>
        </div>
      </div>
    );
  }

  if (!isAdminVerified) {
    return (
      <div className="max-w-lg mx-auto rounded-3xl bg-white dark:bg-[#15101A] border border-rose-500/30 p-7 text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-500/15 text-rose-500 flex items-center justify-center">
          <Lock size={22} />
        </div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          Accès réservé à l’administrateur
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          Le compte <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{user.email}</span> n’est pas autorisé à administrer XB TUNNEL. Connectez-vous avec <span className="font-mono text-pink-500">{ADMIN_EMAIL}</span>.
        </p>
        <div className="flex flex-wrap gap-2.5 justify-center pt-1">
          <button
            onClick={async () => {
              await signOut(auth);
              handleGoogleSignIn();
            }}
            className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 text-white text-xs font-semibold flex items-center gap-2"
          >
            <LogIn size={15} />
            <span>Changer de compte</span>
          </button>
          <button
            onClick={onJumpToClientSimulator}
            className="min-h-[42px] px-4 rounded-xl bg-slate-100 dark:bg-[#1E1626] text-slate-700 dark:text-slate-200 text-xs font-semibold"
          >
            Voir l’App Client
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl bg-white dark:bg-[#15101A] border border-pink-200/70 dark:border-pink-900/30 p-4 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Clients totaux</span>
            <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
              {stats.total}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-pink-500/10 text-pink-500 flex items-center justify-center">
            <Users size={19} />
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#15101A] border border-pink-200/70 dark:border-pink-900/30 p-4 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Tunnels SSH actifs</span>
            <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
              {stats.activeCount}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
            <ShieldCheck size={19} />
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#15101A] border border-pink-200/70 dark:border-pink-900/30 p-4 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Suspendus</span>
            <div className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
              {stats.suspendedCount}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
            <PauseCircle size={19} />
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#15101A] border border-pink-200/70 dark:border-pink-900/30 p-4 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Comptes Ilimitado</span>
            <div className="text-2xl font-extrabold text-pink-600 dark:text-pink-400 tabular-nums mt-0.5">
              {stats.unlimitedCount}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-pink-500/10 text-pink-500 flex items-center justify-center">
            <InfinityIcon size={19} />
          </div>
        </div>
      </div>

      {/* Main 12-Col Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN */}
        <div className="lg:col-span-5 space-y-6">
          {/* Card 1: Provision SSH-Payload Client */}
          <form
            onSubmit={handleCreateOrPushClient}
            className="rounded-2xl bg-white dark:bg-[#15101A] border border-pink-200/70 dark:border-pink-900/35 p-5 shadow-sm space-y-4"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-pink-100 dark:border-pink-950/60">
              <div className="flex items-center gap-2">
                <UserPlus size={18} className="text-pink-500" />
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Provisionner un Compte SSH - Payload
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Push temps réel vers l’APK XB TUNNEL par ID App
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => signOut(auth)}
                title={`Déconnecter ${user.email}`}
                className="min-h-[34px] px-2.5 rounded-lg bg-slate-100 dark:bg-[#1E1626] hover:bg-slate-200 dark:hover:bg-[#2A1F36] text-slate-600 dark:text-slate-300 text-[11px] font-semibold flex items-center gap-1.5"
              >
                <LogOut size={13} />
                <span>Admin</span>
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-400 font-medium">
                {formError}
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  ID de l’App utilisateur
                </label>
                <button
                  type="button"
                  onClick={() => setClientIdInput(simulatorAppId)}
                  className="text-[11px] font-semibold text-pink-600 dark:text-pink-400 hover:underline"
                >
                  Utiliser ID App ({simulatorAppId})
                </button>
              </div>
              <input
                type="text"
                required
                value={clientIdInput}
                onChange={(e) => setClientIdInput(e.target.value.toUpperCase())}
                placeholder="Ex: XB-7K9P-3M2X"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-sm font-mono font-bold text-pink-600 dark:text-pink-400 placeholder:text-slate-400 placeholder:font-normal focus:border-pink-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Nom du client
                </label>
                <input
                  type="text"
                  required
                  value={clientNameInput}
                  onChange={(e) => setClientNameInput(e.target.value)}
                  placeholder="Ex: kcorp5 VIP"
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-sm text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Remark (Défaut: KCORP TECH)
                </label>
                <input
                  type="text"
                  required
                  value={remarkInput}
                  onChange={(e) => {
                    setTouchedClientSsh(true);
                    setRemarkInput(e.target.value);
                  }}
                  placeholder="ex: NON PAS"
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs font-semibold text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Datos: Ilimitado / Quota */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Datos (Volume Data)
                </label>
                <button
                  type="button"
                  onClick={resetClientFormDefaults}
                  className="text-[11px] font-semibold text-pink-500 hover:text-pink-400 flex items-center gap-1"
                >
                  <RotateCcw size={11} />
                  <span>Défaut KCORP TECH</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsUnlimitedInput(true)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors ${
                    isUnlimitedInput
                      ? 'bg-gradient-to-r from-pink-500 to-rose-600 text-white shadow-sm'
                      : 'bg-slate-100 dark:bg-[#0D0A11] text-slate-600 dark:text-slate-300 hover:text-pink-500'
                  }`}
                >
                  <InfinityIcon size={13} />
                  <span>Ilimitado</span>
                </button>
                {['2', '5', '10', '25', '50', '100'].map((gb) => (
                  <button
                    key={gb}
                    type="button"
                    onClick={() => {
                      setIsUnlimitedInput(false);
                      setQuotaGbInput(gb);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-semibold transition-colors ${
                      !isUnlimitedInput && quotaGbInput === gb
                        ? 'bg-pink-500 text-white'
                        : 'bg-slate-100 dark:bg-[#0D0A11] text-slate-600 dark:text-slate-300 hover:bg-pink-500/10 hover:text-pink-500'
                    }`}
                  >
                    {gb} Go
                  </button>
                ))}
              </div>
              {!isUnlimitedInput && (
                <div className="relative">
                  <input
                    type="number"
                    min="0.5"
                    step="0.5"
                    required
                    value={quotaGbInput}
                    onChange={(e) => setQuotaGbInput(e.target.value)}
                    className="w-full min-h-[40px] pl-3.5 pr-11 py-2 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-sm font-mono font-bold text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                  />
                  <span className="absolute right-3.5 top-2.5 text-xs font-bold text-pink-500">Go</span>
                </div>
              )}
            </div>

            {/* SSH Host, Port, Udpgw */}
            <div className="grid grid-cols-12 gap-2.5">
              <div className="col-span-6">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  SSHhost
                </label>
                <input
                  type="text"
                  required
                  value={sshHostInput}
                  onChange={(e) => {
                    setTouchedClientSsh(true);
                    setSshHostInput(e.target.value);
                  }}
                  placeholder="www.peddygist.com"
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs font-mono text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                />
              </div>
              <div className="col-span-3">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Port
                </label>
                <input
                  type="number"
                  min={1}
                  max={65535}
                  required
                  value={sshPortInput}
                  onChange={(e) => {
                    setTouchedClientSsh(true);
                    setSshPortInput(Number(e.target.value));
                  }}
                  className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs font-mono font-bold text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                />
              </div>
              <div className="col-span-3">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Udpgw
                </label>
                <input
                  type="number"
                  min={0}
                  max={65535}
                  required
                  value={udpgwPortInput}
                  onChange={(e) => {
                    setTouchedClientSsh(true);
                    setUdpgwPortInput(Number(e.target.value));
                  }}
                  className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs font-mono font-bold text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                />
              </div>
            </div>

            {/* User, Pass, Limit, Days */}
            <div className="grid grid-cols-12 gap-2.5">
              <div className="col-span-4">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  User
                </label>
                <input
                  type="text"
                  required
                  value={sshUserInput}
                  onChange={(e) => {
                    setTouchedClientSsh(true);
                    setSshUserInput(e.target.value);
                  }}
                  placeholder="kcorp5"
                  className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs font-mono text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                />
              </div>
              <div className="col-span-4">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Pass
                </label>
                <input
                  type="text"
                  required
                  value={sshPassInput}
                  onChange={(e) => {
                    setTouchedClientSsh(true);
                    setSshPassInput(e.target.value);
                  }}
                  placeholder="Aerrty31"
                  className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs font-mono text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Limit
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={maxConnectionsInput}
                  onChange={(e) => setMaxConnectionsInput(Number(e.target.value))}
                  className="w-full min-h-[38px] px-2 py-1.5 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs font-mono font-bold text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Days
                </label>
                <input
                  type="number"
                  min={1}
                  max={3650}
                  required
                  value={expireDaysInput}
                  onChange={(e) => setExpireDaysInput(Number(e.target.value))}
                  className="w-full min-h-[38px] px-2 py-1.5 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs font-mono font-bold text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Payload */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Payload HTTP / WebSocket
              </label>
              <textarea
                rows={4}
                required
                value={payloadInput}
                onChange={(e) => {
                  setTouchedClientSsh(true);
                  setPayloadInput(e.target.value);
                }}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-[11px] font-mono text-pink-700 dark:text-pink-300 focus:border-pink-500 focus:outline-none resize-y"
              />
            </div>

            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200/80 dark:border-pink-900/35 cursor-pointer">
              <div>
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                  Verrouiller les identifiants dans l’APK
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Masque User/Pass/Payload dans l’APK tout en connectant le tunnel SSH
                </span>
              </div>
              <input
                type="checkbox"
                checked={lockConfigInput}
                onChange={(e) => setLockConfigInput(e.target.checked)}
                className="w-4 h-4 accent-pink-500"
              />
            </label>

            <button
              type="submit"
              disabled={submittingClient}
              className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 hover:from-pink-600 hover:to-rose-700 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-lg shadow-pink-500/20"
            >
              <Send size={16} />
              <span>{submittingClient ? 'Synchronisation...' : 'Envoyer SSH - Payload en temps réel'}</span>
            </button>
          </form>

          {/* Card 2: Global Default SSH - Payload Engine */}
          <form
            onSubmit={handleSaveVpsSettings}
            className="rounded-2xl bg-white dark:bg-[#15101A] border border-pink-200/70 dark:border-pink-900/35 p-5 shadow-sm space-y-4"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-pink-100 dark:border-pink-950/60">
              <div className="flex items-center gap-2">
                <Terminal size={18} className="text-pink-500" />
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Moteur SSH - Payload par Défaut
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Configuration maître sauvegardée sur le serveur VPS
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-mono font-semibold text-pink-600 dark:text-pink-400">
                SSH - Payload
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Remark par défaut
                </label>
                <input
                  type="text"
                  value={defaultRemark}
                  onChange={(e) => setDefaultRemark(e.target.value)}
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs font-semibold text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  SSHhost par défaut
                </label>
                <input
                  type="text"
                  value={defaultSshHost}
                  onChange={(e) => setDefaultSshHost(e.target.value)}
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs font-mono font-bold text-pink-600 dark:text-pink-400 focus:border-pink-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Port</label>
                <input
                  type="number"
                  value={defaultSshPort}
                  onChange={(e) => setDefaultSshPort(Number(e.target.value))}
                  className="w-full min-h-[36px] px-2.5 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs font-mono text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Udpgw</label>
                <input
                  type="number"
                  value={defaultUdpgwPort}
                  onChange={(e) => setDefaultUdpgwPort(Number(e.target.value))}
                  className="w-full min-h-[36px] px-2.5 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs font-mono text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">User</label>
                <input
                  type="text"
                  value={defaultSshUser}
                  onChange={(e) => setDefaultSshUser(e.target.value)}
                  className="w-full min-h-[36px] px-2.5 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs font-mono text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Pass</label>
                <input
                  type="text"
                  value={defaultSshPass}
                  onChange={(e) => setDefaultSshPass(e.target.value)}
                  className="w-full min-h-[36px] px-2.5 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs font-mono text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Payload maître par défaut
              </label>
              <textarea
                rows={3}
                value={defaultPayload}
                onChange={(e) => setDefaultPayload(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-[11px] font-mono text-slate-700 dark:text-slate-300 focus:border-pink-500 focus:outline-none resize-y"
              />
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200/80 dark:border-pink-900/35 p-3 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  URI SSH - Payload généré :
                </span>
                <button
                  type="button"
                  onClick={() => copyText('preview-ssh', compiledPreviewSshUri, 'Lien SSH')}
                  className="text-[11px] font-semibold text-pink-600 dark:text-pink-400 flex items-center gap-1"
                >
                  {copiedKey === 'preview-ssh' ? <Check size={12} /> : <Copy size={12} />}
                  <span>Copier</span>
                </button>
              </div>
              <p className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400 break-all leading-relaxed line-clamp-3">
                {compiledPreviewSshUri}
              </p>
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="w-full min-h-[42px] rounded-xl bg-slate-900 dark:bg-[#23192D] hover:bg-slate-800 dark:hover:bg-[#2E213B] text-white font-semibold text-xs flex items-center justify-center gap-2 transition-colors border border-pink-500/20"
            >
              <Save size={15} />
              <span>{savingSettings ? 'Sauvegarde...' : 'Enregistrer les défauts SSH sur le VPS'}</span>
            </button>
          </form>
        </div>

        {/* RIGHT COLUMN: Live Clients Console */}
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-2xl bg-white dark:bg-[#15101A] border border-pink-200/70 dark:border-pink-900/35 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-pink-100 dark:border-pink-950/60">
              <div className="flex items-center gap-2">
                <Radio size={18} className="text-pink-500" />
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Clients SSH - Payload sur le Panel VPS
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Synchronisation temps réel avec les APK Android XB TUNNEL
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onJumpToClientSimulator}
                className="min-h-[36px] px-3 rounded-xl bg-pink-500/10 hover:bg-pink-500/15 border border-pink-500/30 text-pink-600 dark:text-pink-400 text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Smartphone size={14} />
                <span>Tester côté Client</span>
              </button>
            </div>

            {/* Search & Filter */}
            <div className="flex flex-wrap gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search size={15} className="absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher par ID (XB-...), nom, user ou SSHhost..."
                  className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40">
                {[
                  { id: 'all', label: 'Tous' },
                  { id: 'active', label: 'Actifs' },
                  { id: 'suspended', label: 'Suspendus' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id as 'all' | 'active' | 'suspended')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      statusFilter === f.id
                        ? 'bg-white dark:bg-[#24192F] text-pink-600 dark:text-pink-400 shadow-sm'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Clients List */}
            {loadingClients ? (
              <div className="py-12 text-center space-y-2">
                <RefreshCw size={24} className="mx-auto text-pink-500 animate-spin" />
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Chargement des comptes SSH - Payload...
                </p>
              </div>
            ) : filteredClients.length === 0 ? (
              <div className="py-12 text-center space-y-2 rounded-2xl bg-slate-50 dark:bg-[#0D0A11] border border-dashed border-pink-200 dark:border-pink-900/40 p-6">
                <Shield size={28} className="mx-auto text-pink-400" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  Aucun compte SSH provisionné pour le moment
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                  Ajoutez un ID <code className="font-mono text-pink-500">XB-XXXX-XXXX</code> à gauche avec le compte Dark Tunnel ({DEFAULT_SSH_HOST}:{DEFAULT_SSH_PORT}@{DEFAULT_SSH_USER}:{DEFAULT_SSH_PASS}) et son Payload.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredClients.map((client) => {
                  const isUnlimited = client.quotaGb <= 0 || client.quotaBytes <= 0;
                  const pct =
                    !isUnlimited && client.quotaBytes > 0
                      ? Math.min(100, Math.round((client.consumedBytes / client.quotaBytes) * 100))
                      : 0;
                  const isSuspended = client.status === 'suspended';
                  const clientSshUri = buildSshUri({
                    remark: client.remark,
                    sshHost: client.sshHost,
                    sshPort: client.sshPort,
                    udpgwPort: client.udpgwPort,
                    sshUser: client.sshUser,
                    sshPass: client.sshPass,
                    payload: client.payload,
                  });

                  return (
                    <div
                      key={client.clientId}
                      className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                        isSuspended
                          ? 'bg-amber-500/5 border-amber-500/30'
                          : 'bg-slate-50/80 dark:bg-[#0D0A11] border-slate-200/80 dark:border-pink-900/35'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-extrabold px-2.5 py-1 rounded-lg bg-pink-500/15 text-pink-600 dark:text-pink-400 border border-pink-500/25">
                              {client.clientId}
                            </span>
                            <button
                              type="button"
                              onClick={() => copyText(`id-${client.clientId}`, client.clientId, 'ID App')}
                              className="text-slate-400 hover:text-pink-500 transition-colors"
                              title="Copier l'ID"
                            >
                              {copiedKey === `id-${client.clientId}` ? (
                                <Check size={14} className="text-emerald-500" />
                              ) : (
                                <Copy size={14} />
                              )}
                            </button>
                            <span className="text-sm font-bold text-slate-900 dark:text-white">
                              {client.clientName}
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-pink-500/10 text-pink-600 dark:text-pink-300">
                              {client.remark}
                            </span>
                            <span
                              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md ${
                                isSuspended
                                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                  : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              }`}
                            >
                              {isSuspended ? 'Suspendu' : 'Actif'}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                            <span>
                              Dark Tunnel: <strong className="text-slate-700 dark:text-slate-200">{client.sshHost}:{client.sshPort}@{client.sshUser}:{client.sshPass}</strong>
                            </span>
                            <span>
                              Udpgw: <strong className="text-slate-700 dark:text-slate-200">{client.udpgwPort}</strong>
                            </span>
                            <span>
                              Limit: <strong className="text-slate-700 dark:text-slate-200">{client.maxConnections}</strong>
                            </span>
                            <span>
                              Expire: <strong className="text-slate-700 dark:text-slate-200">{client.expireDate}</strong>
                            </span>
                            <span>Rev #{client.configRevision}</span>
                            {client.locked && (
                              <span className="inline-flex items-center gap-1 text-pink-500">
                                <Lock size={11} /> Verrouillé
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="text-right tabular-nums">
                          <div className="text-sm font-extrabold text-pink-600 dark:text-pink-400 font-mono flex items-center justify-end gap-1">
                            {isUnlimited ? (
                              <>
                                <InfinityIcon size={15} />
                                <span>Ilimitado</span>
                              </>
                            ) : (
                              <span>{client.quotaGb} Go</span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {formatBytes(client.consumedBytes)} utilisés
                          </div>
                        </div>
                      </div>

                      {!isUnlimited && (
                        <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              pct >= 90 ? 'bg-rose-500' : 'bg-gradient-to-r from-pink-500 to-rose-500'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      )}

                      {/* Actions */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => copyText(`uri-${client.clientId}`, clientSshUri, 'Lien SSH')}
                            className="px-2.5 py-1.5 rounded-lg bg-pink-500/10 hover:bg-pink-500/20 text-pink-600 dark:text-pink-400 text-[11px] font-semibold flex items-center gap-1"
                          >
                            {copiedKey === `uri-${client.clientId}` ? <Check size={12} /> : <Copy size={12} />}
                            <span>URI SSH</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleQuickAdd5Gb(client)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[11px] font-semibold flex items-center gap-1"
                          >
                            <Plus size={12} />
                            <span>+5 Go</span>
                          </button>

                          {!isUnlimited && (
                            <button
                              type="button"
                              onClick={() => handleSetUnlimited(client)}
                              className="px-2.5 py-1.5 rounded-lg bg-fuchsia-500/10 hover:bg-fuchsia-500/20 text-fuchsia-600 dark:text-fuchsia-400 text-[11px] font-semibold flex items-center gap-1"
                            >
                              <InfinityIcon size={12} />
                              <span>Ilimitado</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleToggleClientStatus(client)}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 ${
                              isSuspended
                                ? 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                                : 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {isSuspended ? <PlayCircle size={12} /> : <PauseCircle size={12} />}
                            <span>{isSuspended ? 'Réactiver' : 'Suspendre'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditModal(client)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-200/70 dark:bg-[#1E1626] hover:bg-slate-200 dark:hover:bg-[#2A1F36] text-slate-700 dark:text-slate-200 text-[11px] font-semibold flex items-center gap-1"
                          >
                            <Edit3 size={12} />
                            <span>Modifier</span>
                          </button>
                        </div>

                        {confirmDeleteId === client.clientId ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDeleteClient(client.clientId)}
                              className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold"
                            >
                              Confirmer
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-semibold"
                            >
                              Annuler
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(client.clientId)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                            title="Supprimer ce client"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Edit Client Modal */}
      {editingClient && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#15101A] border border-pink-200 dark:border-pink-900/50 p-6 shadow-2xl space-y-4 my-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-pink-100 dark:border-pink-950/60">
              <div className="flex items-center gap-2">
                <Key size={18} className="text-pink-500" />
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Modifier SSH - Payload • {editingClient.clientId}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    La mise à jour s’applique instantanément sur l’APK du client
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingClient(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nom du client
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full min-h-[38px] px-3 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Remark
                </label>
                <input
                  type="text"
                  required
                  value={editRemark}
                  onChange={(e) => setEditRemark(e.target.value)}
                  className="w-full min-h-[38px] px-3 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-12 gap-2.5">
              <div className="col-span-6">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  SSHhost
                </label>
                <input
                  type="text"
                  required
                  value={editSshHost}
                  onChange={(e) => setEditSshHost(e.target.value)}
                  className="w-full min-h-[38px] px-3 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs font-mono text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                />
              </div>
              <div className="col-span-3">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Port
                </label>
                <input
                  type="number"
                  min={1}
                  max={65535}
                  required
                  value={editSshPort}
                  onChange={(e) => setEditSshPort(Number(e.target.value))}
                  className="w-full min-h-[38px] px-2.5 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs font-mono text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                />
              </div>
              <div className="col-span-3">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Udpgw
                </label>
                <input
                  type="number"
                  min={0}
                  max={65535}
                  required
                  value={editUdpgwPort}
                  onChange={(e) => setEditUdpgwPort(Number(e.target.value))}
                  className="w-full min-h-[38px] px-2.5 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs font-mono text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-12 gap-2.5">
              <div className="col-span-5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  User
                </label>
                <input
                  type="text"
                  required
                  value={editSshUser}
                  onChange={(e) => setEditSshUser(e.target.value)}
                  className="w-full min-h-[38px] px-3 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs font-mono text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                />
              </div>
              <div className="col-span-5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Pass
                </label>
                <input
                  type="text"
                  required
                  value={editSshPass}
                  onChange={(e) => setEditSshPass(e.target.value)}
                  className="w-full min-h-[38px] px-3 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs font-mono text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Limit
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={editMaxConnections}
                  onChange={(e) => setEditMaxConnections(Number(e.target.value))}
                  className="w-full min-h-[38px] px-2.5 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs font-mono text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Datos
                  </label>
                  <button
                    type="button"
                    onClick={() => setEditUnlimited(!editUnlimited)}
                    className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                      editUnlimited
                        ? 'bg-pink-500 text-white'
                        : 'bg-slate-100 dark:bg-[#0D0A11] text-slate-500'
                    }`}
                  >
                    {editUnlimited ? 'Ilimitado' : 'Limité (Go)'}
                  </button>
                </div>
                {editUnlimited ? (
                  <div className="min-h-[38px] px-3 rounded-xl bg-pink-500/10 border border-pink-500/30 flex items-center gap-1.5 text-xs font-bold text-pink-500">
                    <InfinityIcon size={14} />
                    <span>Datos : Ilimitado</span>
                  </div>
                ) : (
                  <input
                    type="number"
                    min="0.5"
                    step="0.5"
                    required
                    value={editQuotaGb}
                    onChange={(e) => setEditQuotaGb(e.target.value)}
                    className="w-full min-h-[38px] px-3 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs font-mono text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                  />
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Date d’expiration
                </label>
                <input
                  type="date"
                  required
                  value={editExpireDate}
                  onChange={(e) => setEditExpireDate(e.target.value)}
                  className="w-full min-h-[38px] px-3 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-xs font-mono text-slate-900 dark:text-white focus:border-pink-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Payload HTTP / SSH
              </label>
              <textarea
                rows={3}
                required
                value={editPayload}
                onChange={(e) => setEditPayload(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 text-[11px] font-mono text-pink-700 dark:text-pink-300 focus:border-pink-500 focus:outline-none resize-y"
              />
            </div>

            <div className="space-y-2">
              <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 cursor-pointer">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Verrouiller les paramètres SSH dans l’APK
                </span>
                <input
                  type="checkbox"
                  checked={editLocked}
                  onChange={(e) => setEditLocked(e.target.checked)}
                  className="w-4 h-4 accent-pink-500"
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#0D0A11] border border-slate-200 dark:border-pink-900/40 cursor-pointer">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Réinitialiser le compteur consommé (0 B)
                </span>
                <input
                  type="checkbox"
                  checked={editResetUsage}
                  onChange={(e) => setEditResetUsage(e.target.checked)}
                  className="w-4 h-4 accent-pink-500"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setEditingClient(null)}
                className="min-h-[40px] px-4 rounded-xl bg-slate-100 dark:bg-[#1E1626] text-slate-700 dark:text-slate-300 text-xs font-semibold"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="min-h-[40px] px-5 rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 hover:from-pink-600 hover:to-rose-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
              >
                <Globe size={14} />
                <span>{savingEdit ? 'Enregistrement...' : 'Appliquer & Synchroniser'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

import { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from './supabaseClient';
import { QRCodeCanvas } from 'qrcode.react';
import { generatePrintReadyPDF, generateCSV, type QRItem } from './pdfGenerator';
import SuperAdminView from './SuperAdminView';
import {
  ShieldCheck,
  QrCode,
  Layers,
  History,
  LogOut,
  FileDown,
  FileSpreadsheet,
  AlertTriangle,
  CheckCircle2,
  Package,
  Building2,
  Gauge,
  Ban,
  RotateCcw,
  Search,
  ShieldAlert,
  FolderKanban,
  Inbox,
  Check,
  KeyRound,
  Palette,
  Upload,
} from 'lucide-react';
import type { Session } from '@supabase/supabase-js';

const VERIFY_BASE_URL = import.meta.env.VITE_VERIFY_BASE_URL || 'http://localhost:5173';

interface TenantInfo {
  id: string;
  company_name: string;
  hotline: string;
  logo_url?: string | null;
  brand_color?: string | null;
  quota_limit: number;
  quota_used: number;
  is_active: boolean;
}

interface BottleRecord {
  id: string;
  code: string;
  pin?: string | null;
  product_name: string;
  batch_number: string;
  status: string;
  scan_count: number;
  first_scanned_at: string | null;
  created_at: string;
}

interface FakeReport {
  id: string;
  bottle_code: string;
  product_name: string;
  shop_name: string;
  township: string;
  reporter_phone: string;
  notes: string;
  status: 'pending' | 'resolved';
  created_at: string;
}

function generateUniqueCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = 'VT-';
  for (let i = 0; i < 8; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

function generatePin() {
  return Math.floor(1000 + Math.random() * 9000).toString();
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    const checkUser = async (currentSession: Session | null) => {
      setSession(currentSession);
      if (currentSession) {
        const { data } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', currentSession.user.id)
          .single();
        setRole(data?.role || 'client_admin');
      } else {
        setRole(null);
      }
      setAuthLoading(false);
    };

    supabase.auth.getSession().then(({ data: { session } }) => checkUser(session));

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      checkUser(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  if (authLoading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', fontFamily: 'sans-serif' }}>
        ခဏစောင့်ပါ...
      </div>
    );
  }

  if (!session) {
    return <LoginView />;
  }

  if (role === 'super_admin') {
    return <SuperAdminView userEmail={session.user.email || ''} />;
  }

  return <AdminDashboard userId={session.user.id} userEmail={session.user.email || ''} />;
}

// ==========================================
// ၁။ Admin Login စာမျက်နှာ
// ==========================================
function LoginView() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setError('Email သို့မဟုတ် Password မှားယွင်းနေပါသည်။');
    setLoading(false);
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#f1f5f9', fontFamily: 'sans-serif', padding: '20px' }}>
      <div style={{ backgroundColor: '#fff', padding: '36px', borderRadius: '16px', boxShadow: '0 10px 25px rgba(0,0,0,0.06)', width: '100%', maxWidth: '400px' }}>
        <div style={{ textAlign: 'center', marginBottom: '24px' }}>
          <div style={{ display: 'inline-flex', padding: '12px', backgroundColor: '#eff6ff', borderRadius: '12px', color: '#2563eb', marginBottom: '12px' }}>
            <ShieldCheck size={32} />
          </div>
          <h2 style={{ margin: '0 0 6px', color: '#0f172a' }}>VeriTag SaaS Portal</h2>
          <p style={{ margin: 0, color: '#64748b', fontSize: '14px' }}>စက်ရုံ QR ထုတ်လုပ်ရေးနှင့် စီမံခန့်ခွဲမှုစနစ်</p>
        </div>

        <form onSubmit={handleLogin}>
          <div style={{ marginBottom: '16px' }}>
            <label style={labelStyle}>Admin Email</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@company.com" style={inputStyle} />
          </div>
          <div style={{ marginBottom: '20px' }}>
            <label style={labelStyle}>Password</label>
            <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" style={inputStyle} />
          </div>
          {error && (
            <div style={{ color: '#dc2626', fontSize: '13px', marginBottom: '16px', backgroundColor: '#fef2f2', padding: '10px', borderRadius: '8px' }}>
              {error}
            </div>
          )}
          <button
            type="submit"
            disabled={loading}
            style={{ width: '100%', padding: '12px', backgroundColor: '#2563eb', color: '#fff', border: 'none', borderRadius: '8px', fontSize: '15px', fontWeight: 600, cursor: 'pointer' }}
          >
            {loading ? 'ဝင်ရောက်နေပါသည်...' : 'ဝင်ရောက်မည် (Login)'}
          </button>
        </form>
      </div>
    </div>
  );
}

// ==========================================
// ၂။ SaaS Client Admin Dashboard
// ==========================================
function AdminDashboard({ userId, userEmail }: { userId: string; userEmail: string }) {
  const [tenant, setTenant] = useState<TenantInfo | null>(null);
  const [tenantError, setTenantError] = useState('');
  const [activeTab, setActiveTab] = useState<'bulk' | 'single' | 'batches' | 'alerts' | 'reports' | 'history' | 'brand'>('bulk');
  const [history, setHistory] = useState<BottleRecord[]>([]);
  const [reports, setReports] = useState<FakeReport[]>([]);

  // Form States
  const [productName, setProductName] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [quantity, setQuantity] = useState(70);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [lastBatchItems, setLastBatchItems] = useState<QRItem[]>([]);
  const [singleResult, setSingleResult] = useState<{ code: string; pin: string } | null>(null);

  // Brand Customization States
  const [brandLogoUrl, setBrandLogoUrl] = useState('');
  const [brandColor, setBrandColor] = useState('#2563eb');
  const [brandHotline, setBrandHotline] = useState('');
  const [savingBrand, setSavingBrand] = useState(false);
  const [brandMsg, setBrandMsg] = useState('');

  // History Search & Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unscanned' | 'authentic' | 'suspicious' | 'revoked'>('all');

  const loadData = useCallback(async () => {
    const { data: profile, error: pErr } = await supabase
      .from('profiles')
      .select('tenant_id')
      .eq('id', userId)
      .single();

    if (pErr || !profile?.tenant_id) {
      setTenantError('ဤအကောင့်ကို မည်သည့်ကုမ္ပဏီ (Tenant) နှင့်မျှ ချိတ်ဆက်မထားပါ။ Super Admin ထံ ဆက်သွယ်ပါ။');
      return;
    }

    const { data: tenantData } = await supabase
      .from('tenants')
      .select('*')
      .eq('id', profile.tenant_id)
      .single();

    if (tenantData) {
      setTenant(tenantData);
      setBrandLogoUrl(tenantData.logo_url || '');
      setBrandColor(tenantData.brand_color || '#2563eb');
      setBrandHotline(tenantData.hotline || '');
    }

    const { data: bottlesData } = await supabase
      .from('bottles')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(1000);

    if (bottlesData) setHistory(bottlesData);

    const { data: reportsData } = await supabase
      .from('fake_reports')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);

    if (reportsData) setReports(reportsData as FakeReport[]);
  }, [userId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const stats = useMemo(() => {
    const total = history.length;
    const scanned = history.filter((b) => b.scan_count >= 1).length;
    const suspicious = history.filter((b) => b.scan_count > 1).length;
    const revoked = history.filter((b) => b.status === 'revoked').length;
    return { total, scanned, suspicious, revoked };
  }, [history]);

  const suspiciousList = useMemo(() => history.filter((b) => b.scan_count > 1), [history]);
  const pendingReportsCount = useMemo(() => reports.filter((r) => r.status === 'pending').length, [reports]);

  const batchGroups = useMemo(() => {
    const map = new Map<string, { batch: string; product: string; total: number; scanned: number; suspicious: number; revoked: number }>();
    for (const b of history) {
      const existing = map.get(b.batch_number) || {
        batch: b.batch_number,
        product: b.product_name,
        total: 0,
        scanned: 0,
        suspicious: 0,
        revoked: 0,
      };
      existing.total += 1;
      if (b.scan_count >= 1) existing.scanned += 1;
      if (b.scan_count > 1) existing.suspicious += 1;
      if (b.status === 'revoked') existing.revoked += 1;
      map.set(b.batch_number, existing);
    }
    return Array.from(map.values());
  }, [history]);

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return history.filter((item) => {
      const matchesQuery =
        !q ||
        item.code.toLowerCase().includes(q) ||
        item.product_name.toLowerCase().includes(q) ||
        item.batch_number.toLowerCase().includes(q) ||
        (item.pin && item.pin.includes(q));

      if (!matchesQuery) return false;
      if (statusFilter === 'revoked') return item.status === 'revoked';
      if (statusFilter === 'unscanned') return item.status !== 'revoked' && item.scan_count === 0;
      if (statusFilter === 'authentic') return item.status !== 'revoked' && item.scan_count === 1;
      if (statusFilter === 'suspicious') return item.status !== 'revoked' && item.scan_count > 1;
      return true;
    });
  }, [history, searchQuery, statusFilter]);

  if (tenantError) {
    return (
      <div style={{ padding: '40px', textAlign: 'center', fontFamily: 'sans-serif' }}>
        <h3 style={{ color: '#dc2626' }}>{tenantError}</h3>
        <button onClick={() => supabase.auth.signOut()} style={{ padding: '10px 20px', cursor: 'pointer' }}>
          ထွက်မည်
        </button>
      </div>
    );
  }

  if (!tenant) {
    return <div style={{ padding: '40px', textAlign: 'center', fontFamily: 'sans-serif' }}>ကုမ္ပဏီအချက်အလက် ဖတ်နေပါသည်...</div>;
  }

  const remainingQuota = Math.max(0, tenant.quota_limit - tenant.quota_used);
  const quotaPercent = Math.min(100, Math.round((tenant.quota_used / tenant.quota_limit) * 100));
  const isFormValid = productName.trim().length > 0 && batchNumber.trim().length > 0;
  const activeBrandColor = tenant.brand_color || '#2563eb';

  // Logo ပုံဖိုင် Upload တင်ခြင်း (Base64)
  const handleLogoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 200 * 1024) {
      alert('Logo ပုံဖိုင်အရွယ်အစားသည် 200KB ထက် မကျော်ရပါ။ ပုံအရွယ်အစားသေးသော PNG/JPG ကို ရွေးချယ်ပါ။');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setBrandLogoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  // Brand Settings သိမ်းဆည်းခြင်း
  const handleSaveBrandSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBrand(true);
    setBrandMsg('');

    const { error } = await supabase.rpc('update_own_brand_settings', {
      p_logo_url: brandLogoUrl,
      p_brand_color: brandColor,
      p_hotline: brandHotline,
    });

    setSavingBrand(false);
    if (error) {
      alert('သိမ်းဆည်းရာတွင် အမှားဖြစ်နေပါသည်: ' + error.message);
    } else {
      setBrandMsg('✓ Brand Logo နှင့် အရောင်ကို အောင်မြင်စွာ သိမ်းဆည်းပြီးပါပြီ။');
      loadData();
    }
  };

  // Report Status ပြောင်းခြင်း
  const handleToggleReportStatus = async (report: FakeReport) => {
    const newStatus = report.status === 'pending' ? 'resolved' : 'pending';
    const { error } = await supabase
      .from('fake_reports')
      .update({ status: newStatus })
      .eq('id', report.id);

    if (error) alert('Error: ' + error.message);
    else loadData();
  };

  // Batch Kill Switch
  const handleToggleBatchStatus = async (batchName: string, newStatus: 'revoked' | 'active') => {
    const msg =
      newStatus === 'revoked'
        ? `Batch "${batchName}" တစ်ခုလုံးကို ပယ်ဖျက် (Revoke) မှာ သေချာပါသလား?\nဤ Batch ထဲမှ QR အားလုံးကို စကင်န်ဖတ်ပါက အနီရောင် ပယ်ဖျက်ပြီးသတိပေးချက် ပေါ်ပါမည်။`
        : `Batch "${batchName}" ကို ပြန်လည်အသက်သွင်း (Restore) မှာ သေချာပါသလား?`;

    if (!confirm(msg)) return;

    const { error } = await supabase
      .from('bottles')
      .update({ status: newStatus })
      .eq('batch_number', batchName);

    if (error) alert('Error: ' + error.message);
    else loadData();
  };

  // ပုလင်း ၁ လုံးချင်း Revoke / Restore
  const handleToggleBottleStatus = async (bottle: BottleRecord) => {
    const newStatus = bottle.status === 'revoked' ? 'active' : 'revoked';
    const actionLabel = newStatus === 'revoked' ? 'ပယ်ဖျက် (Revoke)' : 'ပြန်ဖွင့် (Restore)';
    if (!confirm(`${bottle.code} ကို ${actionLabel} လုပ်မှာ သေချာပါသလား?`)) return;

    const { error } = await supabase
      .from('bottles')
      .update({ status: newStatus })
      .eq('id', bottle.id);

    if (error) alert('Error: ' + error.message);
    else loadData();
  };

  // Bulk Generate
  const handleBulkGenerate = async (exportType: 'pdf' | 'csv') => {
    if (!isFormValid) {
      setStatusMsg('');
      alert('ကုန်ပစ္စည်းအမည်နှင့် Batch နံပါတ် နှစ်ခုလုံးကို အရင်ရိုက်ထည့်ပါ။');
      return;
    }
    if (!tenant.is_active) {
      alert('သင့်ကုမ္ပဏီအကောင့်ကို ခေတ္တရပ်ဆိုင်းထားပါသည်။');
      return;
    }
    if (quantity < 1 || quantity > 5000) {
      alert('တစ်ကြိမ်လျှင် ၁ ခုမှ ၅,၀၀၀ ခုအတွင်းသာ ထုတ်နိုင်ပါသည်။');
      return;
    }
    if (quantity > remainingQuota) {
      alert(`Quota မလုံလောက်ပါ။ လက်ကျန် ${remainingQuota} ခုသာ ရှိပါတော့သည်။ Package ထပ်မံဝယ်ယူပါ။`);
      return;
    }

    setLoading(true);
    setStatusMsg('Unique Code နှင့် 4-Digit PIN များ ဖန်တီးပြီး Database ထဲ သိမ်းနေပါသည်...');

    const cleanProduct = productName.trim();
    const cleanBatch = batchNumber.trim();

    const codeSet = new Set<string>();
    while (codeSet.size < quantity) {
      codeSet.add(generateUniqueCode());
    }

    const records = Array.from(codeSet).map((code) => ({
      code,
      pin: generatePin(),
      product_name: cleanProduct,
      batch_number: cleanBatch,
      tenant_id: tenant.id,
      status: 'active',
    }));

    const chunkSize = 500;
    for (let i = 0; i < records.length; i += chunkSize) {
      const { error } = await supabase.from('bottles').insert(records.slice(i, i + chunkSize));
      if (error) {
        alert('Database Error: ' + error.message);
        setLoading(false);
        return;
      }
    }

    const qrItems: QRItem[] = records.map((r) => ({
      code: r.code,
      pin: r.pin,
      product_name: r.product_name,
      batch_number: r.batch_number,
      url: `${VERIFY_BASE_URL}/?code=${r.code}`,
    }));

    setLastBatchItems(qrItems);
    setStatusMsg(exportType === 'pdf' ? '1"x1" Print-Ready PDF (QR + PIN) ဖန်တီးနေပါသည်...' : 'CSV ဖိုင် ဖန်တီးနေပါသည်...');

    if (exportType === 'pdf') {
      await generatePrintReadyPDF(qrItems, cleanBatch);
    } else {
      generateCSV(qrItems, cleanBatch);
    }

    setStatusMsg(`✓ ကုဒ် + 4-Digit PIN ပေါင်း ${quantity} ခု ထုတ်ပြီးပါပြီ။`);
    setLoading(false);
    loadData();
  };

  // Single Generate
  const handleSingleGenerate = async () => {
    if (!isFormValid) {
      alert('ကုန်ပစ္စည်းအမည်နှင့် Batch နံပါတ် နှစ်ခုလုံးကို အရင်ရိုက်ထည့်ပါ။');
      return;
    }
    if (!tenant.is_active) {
      alert('သင့်ကုမ္ပဏီအကောင့်ကို ခေတ္တရပ်ဆိုင်းထားပါသည်။');
      return;
    }
    if (remainingQuota < 1) {
      alert('Quota ကုန်သွားပါပြီ။ Package ထပ်မံဝယ်ယူပါ။');
      return;
    }

    setLoading(true);
    const newCode = generateUniqueCode();
    const newPin = generatePin();
    const { error } = await supabase.from('bottles').insert([
      {
        code: newCode,
        pin: newPin,
        product_name: productName.trim(),
        batch_number: batchNumber.trim(),
        tenant_id: tenant.id,
        status: 'active',
      },
    ]);

    if (error) {
      alert('Error: ' + error.message);
    } else {
      setSingleResult({ code: newCode, pin: newPin });
      loadData();
    }
    setLoading(false);
  };

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f8fafc', fontFamily: 'sans-serif', color: '#0f172a' }}>
      {/* Top Header */}
      <header style={{ backgroundColor: '#fff', borderBottom: `3px solid ${activeBrandColor}`, padding: '14px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {tenant.logo_url ? (
            <img
              src={tenant.logo_url}
              alt={tenant.company_name}
              style={{ width: '42px', height: '42px', objectFit: 'contain', borderRadius: '10px', border: '1px solid #e2e8f0', padding: '2px', backgroundColor: '#fff' }}
            />
          ) : (
            <div style={{ padding: '8px', backgroundColor: '#eff6ff', borderRadius: '10px', color: activeBrandColor }}>
              <Building2 size={24} />
            </div>
          )}
          <div>
            <div style={{ fontWeight: 700, fontSize: '17px' }}>{tenant.company_name}</div>
            <div style={{ fontSize: '12px', color: '#64748b' }}>VeriTag SaaS • {userEmail}</div>
          </div>
        </div>
        <button
          onClick={() => supabase.auth.signOut()}
          style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '8px', border: '1px solid #e2e8f0', backgroundColor: '#fff', cursor: 'pointer', fontSize: '13px', color: '#475569' }}
        >
          <LogOut size={16} /> ထွက်မည်
        </button>
      </header>

      <main style={{ maxWidth: '1100px', margin: '0 auto', padding: '24px' }}>
        {/* Quota Progress Banner */}
        <div style={{ backgroundColor: '#fff', padding: '20px 24px', borderRadius: '14px', border: '1px solid #e2e8f0', marginBottom: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
              <Gauge size={20} color={activeBrandColor} />
              <span>QR ထုတ်လုပ်ခွင့် လက်ကျန် (Quota)</span>
            </div>
            <div style={{ fontSize: '14px', fontWeight: 700, color: remainingQuota < 100 ? '#dc2626' : '#0f172a' }}>
              လက်ကျန်: {remainingQuota.toLocaleString()} / {tenant.quota_limit.toLocaleString()} ခု
            </div>
          </div>
          <div style={{ width: '100%', height: '10px', backgroundColor: '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
            <div style={{ width: `${quotaPercent}%`, height: '100%', backgroundColor: quotaPercent > 90 ? '#dc2626' : activeBrandColor, transition: 'width 0.3s ease' }} />
          </div>
          <div style={{ fontSize: '12px', color: '#64748b', marginTop: '8px' }}>
            သုံးစွဲပြီး: {tenant.quota_used.toLocaleString()} ခု ({quotaPercent}%) • Hotline: {tenant.hotline || 'မသတ်မှတ်ရသေး'}
          </div>
        </div>

        {/* Summary Stats */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '24px' }}>
          <StatCard icon={<Package color="#2563eb" />} label="ထုတ်ပြီးစုစုပေါင်း" value={stats.total} bg="#eff6ff" />
          <StatCard icon={<CheckCircle2 color="#16a34a" />} label="စစ်ဆေးပြီး ပုလင်း" value={stats.scanned} bg="#f0fdf4" />
          <StatCard icon={<AlertTriangle color="#dc2626" />} label="အတုသံသယ (၂+ ကြိမ်)" value={stats.suspicious} bg="#fef2f2" />
          <StatCard icon={<Inbox color="#ea580c" />} label="အတုတိုင်ကြားချက် (အသစ်)" value={pendingReportsCount} bg="#fff7ed" />
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', flexWrap: 'wrap' }}>
          <TabButton active={activeTab === 'bulk'} onClick={() => setActiveTab('bulk')} icon={<Layers size={18} />} label="အမြောက်အများထုတ်ရန်" />
          <TabButton active={activeTab === 'single'} onClick={() => setActiveTab('single')} icon={<QrCode size={18} />} label="၁ ခုချင်းထုတ်ရန်" />
          <TabButton active={activeTab === 'batches'} onClick={() => setActiveTab('batches')} icon={<FolderKanban size={18} />} label="Batch Kill Switch" />
          <TabButton
            active={activeTab === 'alerts'}
            onClick={() => setActiveTab('alerts')}
            icon={<ShieldAlert size={18} />}
            label={`အတုသံသယ Alert${suspiciousList.length > 0 ? ` (${suspiciousList.length})` : ''}`}
            danger={suspiciousList.length > 0}
          />
          <TabButton
            active={activeTab === 'reports'}
            onClick={() => setActiveTab('reports')}
            icon={<Inbox size={18} />}
            label={`တိုင်ကြားချက်များ${pendingReportsCount > 0 ? ` (${pendingReportsCount})` : ''}`}
            danger={pendingReportsCount > 0}
          />
          <TabButton active={activeTab === 'history'} onClick={() => setActiveTab('history')} icon={<History size={18} />} label="မှတ်တမ်းနှင့် ရှာဖွေရန်" />
          <TabButton active={activeTab === 'brand'} onClick={() => setActiveTab('brand')} icon={<Palette size={18} />} label="Brand ပြင်ဆင်ရန်" />
        </div>

        {/* Tab 1: Bulk Generate */}
        {activeTab === 'bulk' && (
          <div style={{ backgroundColor: '#fff', padding: '28px', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
            <h3 style={{ marginTop: 0 }}>အမြောက်အများ QR + 4-Digit PIN ထုတ်ရန် (1" x 1" Print-Ready)</h3>
            <p style={{ fontSize: '13px', color: '#64748b', marginBottom: '20px' }}>
              A4 စက္ကူ ၁ ရွက်လျှင် ၁ လက်မပတ်လည် QR + ခဲခြစ် PIN အကွက် <strong>၇၀ ကွက်</strong> အတိအကျ ထွက်ပါမည်။
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '20px' }}>
              <div>
                <label style={labelStyle}>ကုန်ပစ္စည်းအမည် *</label>
                <input style={inputStyle} placeholder="ဥပမာ - Grand Royal 700ml" value={productName} onChange={(e) => setProductName(e.target.value)} />
              </div>
              <div>
                <label style={labelStyle}>Batch နံပါတ် *</label>
                <input style={inputStyle} placeholder="ဥပမာ - BATCH-2026-01" value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} />
              </div>
              <div>
                <label style={labelStyle}>အရေအတွက် (A4 ၁ ရွက် = ၇၀)</label>
                <input type="number" min={1} max={5000} style={inputStyle} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} />
              </div>
            </div>

            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <button
                onClick={() => handleBulkGenerate('pdf')}
                disabled={loading || !isFormValid}
                style={{
                  display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 20px',
                  backgroundColor: activeBrandColor, color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 600,
                  cursor: loading || !isFormValid ? 'not-allowed' : 'pointer',
                  opacity: loading || !isFormValid ? 0.5 : 1,
                }}
              >
                <FileDown size={18} /> {loading ? 'လုပ်ဆောင်နေပါသည်...' : `Print-Ready PDF ထုတ်မည် (${quantity} ခု)`}
              </button>
              <button
                onClick={() => handleBulkGenerate('csv')}
                disabled={loading || !isFormValid}
                style={{
                  display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 20px',
                  backgroundColor: '#0f766e', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 600,
                  cursor: loading || !isFormValid ? 'not-allowed' : 'pointer',
                  opacity: loading || !isFormValid ? 0.5 : 1,
                }}
              >
                <FileSpreadsheet size={18} /> စက်ရုံပို့ရန် CSV ထုတ်မည်
              </button>
            </div>

            {!isFormValid && (
              <div style={{ marginTop: '10px', fontSize: '12px', color: '#dc2626' }}>
                * QR ထုတ်ရန် ကုန်ပစ္စည်းအမည်နှင့် Batch နံပါတ် နှစ်ခုလုံးကို ဖြည့်သွင်းပေးပါ။
              </div>
            )}

            {statusMsg && (
              <div style={{ marginTop: '16px', padding: '12px', backgroundColor: '#f0fdf4', color: '#15803d', borderRadius: '8px', fontWeight: 600, fontSize: '14px' }}>
                {statusMsg}
              </div>
            )}
            {lastBatchItems.length > 0 && !loading && (
              <div style={{ marginTop: '16px', fontSize: '13px', color: '#475569' }}>
                နောက်ဆုံးထုတ်ထားသော Batch ကို ပြန်ဒေါင်းလုဒ်ဆွဲရန်:{' '}
                <button onClick={() => generatePrintReadyPDF(lastBatchItems, batchNumber.trim() || 'BATCH')} style={{ color: '#2563eb', background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline' }}>PDF</button> |{' '}
                <button onClick={() => generateCSV(lastBatchItems, batchNumber.trim() || 'BATCH')} style={{ color: '#0f766e', background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline' }}>CSV</button>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Single Generate */}
        {activeTab === 'single' && (
          <div style={{ backgroundColor: '#fff', padding: '28px', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
            <h3 style={{ marginTop: 0 }}>၁ ခုချင်း QR + 4-Digit PIN ထုတ်ရန်</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '20px' }}>
              <div>
                <label style={labelStyle}>ကုန်ပစ္စည်းအမည် *</label>
                <input style={inputStyle} placeholder="ဥပမာ - Grand Royal 700ml" value={productName} onChange={(e) => setProductName(e.target.value)} />
              </div>
              <div>
                <label style={labelStyle}>Batch နံပါတ် *</label>
                <input style={inputStyle} placeholder="ဥပမာ - BATCH-2026-01" value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} />
              </div>
            </div>
            <button
              onClick={handleSingleGenerate}
              disabled={loading || !isFormValid}
              style={{
                padding: '12px 24px', backgroundColor: activeBrandColor, color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 600,
                cursor: loading || !isFormValid ? 'not-allowed' : 'pointer',
                opacity: loading || !isFormValid ? 0.5 : 1,
              }}
            >
              {loading ? 'ထုတ်နေပါသည်...' : 'Unique QR + PIN ၁ ခု ထုတ်မည်'}
            </button>
            {!isFormValid && (
              <div style={{ marginTop: '10px', fontSize: '12px', color: '#dc2626' }}>
                * QR ထုတ်ရန် ကုန်ပစ္စည်းအမည်နှင့် Batch နံပါတ် နှစ်ခုလုံးကို ဖြည့်သွင်းပေးပါ။
              </div>
            )}

            {singleResult && (
              <div style={{ marginTop: '24px', padding: '24px', border: '1px dashed #cbd5e1', borderRadius: '12px', textAlign: 'center', maxWidth: '300px' }}>
                <div style={{ fontWeight: 700, fontSize: '18px', marginBottom: '12px' }}>{singleResult.code}</div>
                <QRCodeCanvas value={`${VERIFY_BASE_URL}/?code=${singleResult.code}`} size={180} level="M" />
                <div style={{ marginTop: '12px', display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 14px', backgroundColor: '#fef2f2', color: '#dc2626', borderRadius: '8px', fontWeight: 700, fontSize: '15px', fontFamily: 'monospace' }}>
                  <KeyRound size={16} /> Scratch PIN: {singleResult.pin}
                </div>
                <div style={{ marginTop: '12px' }}>
                  <a href={`${VERIFY_BASE_URL}/?code=${singleResult.code}`} target="_blank" rel="noreferrer" style={{ color: '#2563eb', fontSize: '13px' }}>
                    Public Verifier တွင် စမ်းစစ်ကြည့်ရန် ↗
                  </a>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Batch Kill Switch */}
        {activeTab === 'batches' && (
          <div style={{ backgroundColor: '#fff', padding: '24px', borderRadius: '14px', border: '1px solid #e2e8f0', overflowX: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div>
                <h3 style={{ margin: 0 }}>Batch စီမံခန့်ခွဲမှု (Kill Switch)</h3>
                <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#64748b' }}>
                  စတစ်ကာပျောက်ဆုံးခြင်း သို့မဟုတ် အပြင်ပေါက်ကြားခြင်းဖြစ်ပါက Batch တစ်ခုလုံးကို ချက်ချင်းပိတ် (Revoke) နိုင်ပါသည်။
                </p>
              </div>
              <button onClick={loadData} style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer', fontSize: '13px' }}>
                Refresh
              </button>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px', marginTop: '12px' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #e2e8f0', textAlign: 'left', color: '#64748b' }}>
                  <th style={{ padding: '10px' }}>Batch နံပါတ်</th>
                  <th style={{ padding: '10px' }}>ကုန်ပစ္စည်း</th>
                  <th style={{ padding: '10px' }}>စုစုပေါင်း</th>
                  <th style={{ padding: '10px' }}>စစ်ပြီး</th>
                  <th style={{ padding: '10px' }}>အတုသံသယ</th>
                  <th style={{ padding: '10px' }}>အခြေအနေ</th>
                  <th style={{ padding: '10px', textAlign: 'right' }}>Kill Switch</th>
                </tr>
              </thead>
              <tbody>
                {batchGroups.map((g) => {
                  const isFullyRevoked = g.revoked === g.total && g.total > 0;
                  return (
                    <tr key={g.batch} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '12px 10px', fontWeight: 700, fontFamily: 'monospace' }}>{g.batch}</td>
                      <td style={{ padding: '12px 10px' }}>{g.product}</td>
                      <td style={{ padding: '12px 10px' }}>{g.total}</td>
                      <td style={{ padding: '12px 10px', color: '#16a34a', fontWeight: 600 }}>{g.scanned}</td>
                      <td style={{ padding: '12px 10px', color: g.suspicious > 0 ? '#dc2626' : '#64748b', fontWeight: g.suspicious > 0 ? 700 : 400 }}>
                        {g.suspicious}
                      </td>
                      <td style={{ padding: '12px 10px' }}>
                        {isFullyRevoked ? (
                          <span style={{ padding: '4px 8px', borderRadius: '6px', backgroundColor: '#f3e8ff', color: '#7e22ce', fontSize: '12px', fontWeight: 600 }}>
                            ပယ်ဖျက်ပြီး (Revoked)
                          </span>
                        ) : (
                          <span style={{ padding: '4px 8px', borderRadius: '6px', backgroundColor: '#dcfce7', color: '#15803d', fontSize: '12px', fontWeight: 600 }}>
                            Active
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '12px 10px', textAlign: 'right' }}>
                        {isFullyRevoked ? (
                          <button
                            onClick={() => handleToggleBatchStatus(g.batch, 'active')}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 10px', borderRadius: '6px', border: 'none', backgroundColor: '#f0fdf4', color: '#15803d', fontWeight: 600, fontSize: '12px', cursor: 'pointer' }}
                          >
                            <RotateCcw size={14} /> ပြန်ဖွင့်မည်
                          </button>
                        ) : (
                          <button
                            onClick={() => handleToggleBatchStatus(g.batch, 'revoked')}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 10px', borderRadius: '6px', border: 'none', backgroundColor: '#fef2f2', color: '#dc2626', fontWeight: 600, fontSize: '12px', cursor: 'pointer' }}
                          >
                            <Ban size={14} /> Batch ပိတ်မည်
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {batchGroups.length === 0 && (
                  <tr>
                    <td colSpan={7} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                      Batch မှတ်တမ်း မရှိသေးပါ။
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 4: Suspicious Alerts */}
        {activeTab === 'alerts' && (
          <div style={{ backgroundColor: '#fff', padding: '24px', borderRadius: '14px', border: '1px solid #fecaca', overflowX: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, color: '#dc2626', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ShieldAlert size={20} /> အတုသံသယ စောင့်ကြည့်ရေးစင်တာ (၂ ကြိမ်နှင့်အထက် စစ်ခံရသော ကုဒ်များ)
              </h3>
              <button onClick={loadData} style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer', fontSize: '13px' }}>
                Refresh
              </button>
            </div>
            {suspiciousList.length === 0 ? (
              <div style={{ padding: '32px', textAlign: 'center', color: '#16a34a', backgroundColor: '#f0fdf4', borderRadius: '10px', fontWeight: 600 }}>
                ✓ လက်ရှိအချိန်ထိ အတုသံသယဖြစ်ဖွယ် (၂ ကြိမ်နှင့်အထက်) စစ်ဆေးခံရသော ကုဒ်မရှိပါ။
              </div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid #fee2e2', textAlign: 'left', color: '#991b1b' }}>
                    <th style={{ padding: '10px' }}>Code</th>
                    <th style={{ padding: '10px' }}>ကုန်ပစ္စည်း</th>
                    <th style={{ padding: '10px' }}>Batch</th>
                    <th style={{ padding: '10px' }}>စစ်ပြီးအကြိမ်</th>
                    <th style={{ padding: '10px' }}>ပထမဆုံး စစ်ချိန်</th>
                    <th style={{ padding: '10px', textAlign: 'right' }}>အရေးယူရန်</th>
                  </tr>
                </thead>
                <tbody>
                  {suspiciousList.map((item) => (
                    <tr key={item.id} style={{ borderBottom: '1px solid #fef2f2' }}>
                      <td style={{ padding: '10px', fontWeight: 700, fontFamily: 'monospace' }}>{item.code}</td>
                      <td style={{ padding: '10px' }}>{item.product_name}</td>
                      <td style={{ padding: '10px' }}>{item.batch_number}</td>
                      <td style={{ padding: '10px', fontWeight: 700, color: '#dc2626' }}>{item.scan_count} ကြိမ်</td>
                      <td style={{ padding: '10px', fontSize: '12px', color: '#475569' }}>
                        {item.first_scanned_at ? new Date(item.first_scanned_at).toLocaleString() : '-'}
                      </td>
                      <td style={{ padding: '10px', textAlign: 'right' }}>
                        <button
                          onClick={() => handleToggleBottleStatus(item)}
                          style={{
                            padding: '6px 10px', borderRadius: '6px', border: 'none', fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                            backgroundColor: item.status === 'revoked' ? '#f0fdf4' : '#dc2626',
                            color: item.status === 'revoked' ? '#15803d' : '#fff',
                          }}
                        >
                          {item.status === 'revoked' ? 'ပြန်ဖွင့်မည်' : 'ကုဒ်ပိတ်မည် (Revoke)'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Tab 5: Fake Reports Inbox */}
        {activeTab === 'reports' && (
          <div style={{ backgroundColor: '#fff', padding: '24px', borderRadius: '14px', border: '1px solid #fed7aa', overflowX: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <h3 style={{ margin: 0, color: '#c2410c', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Inbox size={20} /> ဝယ်သူများမှ အတုတိုင်ကြားချက်များ (Reports Inbox)
                </h3>
                <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#64748b' }}>
                  အတုသံသယတွေ့ရှိ၍ ဝယ်သူများ ပေးပို့ထားသော ဆိုင်အမည်နှင့် မြို့နယ်စာရင်းများ ဖြစ်ပါသည်။
                </p>
              </div>
              <button onClick={loadData} style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer', fontSize: '13px' }}>
                Refresh
              </button>
            </div>

            {reports.length === 0 ? (
              <div style={{ padding: '32px', textAlign: 'center', color: '#64748b', backgroundColor: '#f8fafc', borderRadius: '10px' }}>
                လက်ရှိအချိန်ထိ အတုတိုင်ကြားချက် မရှိသေးပါ။
              </div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid #ffedd5', textAlign: 'left', color: '#9a3412' }}>
                    <th style={{ padding: '10px' }}>ကုဒ် / ကုန်ပစ္စည်း</th>
                    <th style={{ padding: '10px' }}>ဆိုင်အမည်နှင့် မြို့နယ်</th>
                    <th style={{ padding: '10px' }}>ဖုန်း / မှတ်ချက်</th>
                    <th style={{ padding: '10px' }}>တိုင်ကြားချိန်</th>
                    <th style={{ padding: '10px' }}>အခြေအနေ</th>
                    <th style={{ padding: '10px', textAlign: 'right' }}>လုပ်ဆောင်ချက်</th>
                  </tr>
                </thead>
                <tbody>
                  {reports.map((r) => (
                    <tr key={r.id} style={{ borderBottom: '1px solid #f1f5f9', backgroundColor: r.status === 'pending' ? '#fffbeb' : '#fff' }}>
                      <td style={{ padding: '10px' }}>
                        <div style={{ fontWeight: 700, fontFamily: 'monospace' }}>{r.bottle_code}</div>
                        <div style={{ fontSize: '12px', color: '#64748b' }}>{r.product_name}</div>
                      </td>
                      <td style={{ padding: '10px' }}>
                        <div style={{ fontWeight: 600 }}>{r.shop_name}</div>
                        <div style={{ fontSize: '12px', color: '#475569' }}>{r.township}</div>
                      </td>
                      <td style={{ padding: '10px', fontSize: '13px' }}>
                        <div>{r.reporter_phone || '-'}</div>
                        {r.notes && <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>{r.notes}</div>}
                      </td>
                      <td style={{ padding: '10px', fontSize: '12px', color: '#475569' }}>
                        {new Date(r.created_at).toLocaleString()}
                      </td>
                      <td style={{ padding: '10px' }}>
                        {r.status === 'pending' ? (
                          <span style={{ padding: '4px 8px', borderRadius: '6px', backgroundColor: '#fee2e2', color: '#dc2626', fontSize: '12px', fontWeight: 600 }}>
                            စစ်ဆေးရန်
                          </span>
                        ) : (
                          <span style={{ padding: '4px 8px', borderRadius: '6px', backgroundColor: '#dcfce7', color: '#15803d', fontSize: '12px', fontWeight: 600 }}>
                            ✓ ပြီးစီး
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '10px', textAlign: 'right' }}>
                        <button
                          onClick={() => handleToggleReportStatus(r)}
                          style={{
                            display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 10px', borderRadius: '6px', border: 'none',
                            fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                            backgroundColor: r.status === 'pending' ? '#16a34a' : '#e2e8f0',
                            color: r.status === 'pending' ? '#fff' : '#334155',
                          }}
                        >
                          {r.status === 'pending' ? <><Check size={14} /> စစ်ဆေးပြီး</> : 'ပြန်ဖွင့်'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Tab 6: History with Search & Filter */}
        {activeTab === 'history' && (
          <div style={{ backgroundColor: '#fff', padding: '24px', borderRadius: '14px', border: '1px solid #e2e8f0', overflowX: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
              <h3 style={{ margin: 0 }}>ထုတ်ပြီးသား မှတ်တမ်းများ ({filteredHistory.length})</h3>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <div style={{ position: 'relative' }}>
                  <Search size={16} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                  <input
                    style={{ ...inputStyle, paddingLeft: '32px', width: '220px' }}
                    placeholder="Code, Batch, PIN ရှာရန်..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
                <select
                  style={{ ...inputStyle, width: 'auto' }}
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                >
                  <option value="all">အားလုံးပြမည်</option>
                  <option value="unscanned">မစစ်ရသေး</option>
                  <option value="authentic">✓ အစစ် (စစ်ပြီး)</option>
                  <option value="suspicious">⚠ အတုသံသယ</option>
                  <option value="revoked">🚫 ပယ်ဖျက်ပြီး (Revoked)</option>
                </select>
                <button onClick={loadData} style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer', fontSize: '13px' }}>
                  Refresh
                </button>
              </div>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #e2e8f0', textAlign: 'left', color: '#64748b' }}>
                  <th style={{ padding: '10px' }}>Code</th>
                  <th style={{ padding: '10px' }}>PIN</th>
                  <th style={{ padding: '10px' }}>ကုန်ပစ္စည်း</th>
                  <th style={{ padding: '10px' }}>Batch</th>
                  <th style={{ padding: '10px' }}>အခြေအနေ</th>
                  <th style={{ padding: '10px' }}>စစ်ပြီးအကြိမ်</th>
                  <th style={{ padding: '10px', textAlign: 'right' }}>လုပ်ဆောင်ချက်</th>
                </tr>
              </thead>
              <tbody>
                {filteredHistory.map((item) => (
                  <tr key={item.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '10px', fontWeight: 600, fontFamily: 'monospace' }}>{item.code}</td>
                    <td style={{ padding: '10px', fontWeight: 700, fontFamily: 'monospace', color: '#dc2626' }}>{item.pin || '-'}</td>
                    <td style={{ padding: '10px' }}>{item.product_name}</td>
                    <td style={{ padding: '10px' }}>{item.batch_number}</td>
                    <td style={{ padding: '10px' }}>
                      {item.status === 'revoked' ? (
                        <span style={{ padding: '4px 8px', borderRadius: '6px', backgroundColor: '#f3e8ff', color: '#7e22ce', fontSize: '12px', fontWeight: 600 }}>
                          🚫 ပယ်ဖျက်ပြီး
                        </span>
                      ) : item.scan_count === 0 ? (
                        <span style={{ padding: '4px 8px', borderRadius: '6px', backgroundColor: '#f1f5f9', color: '#475569', fontSize: '12px' }}>
                          မစစ်ရသေး
                        </span>
                      ) : item.scan_count === 1 ? (
                        <span style={{ padding: '4px 8px', borderRadius: '6px', backgroundColor: '#dcfce7', color: '#15803d', fontSize: '12px', fontWeight: 600 }}>
                          ✓ အစစ် (စစ်ပြီး)
                        </span>
                      ) : (
                        <span style={{ padding: '4px 8px', borderRadius: '6px', backgroundColor: '#fee2e2', color: '#dc2626', fontSize: '12px', fontWeight: 600 }}>
                          ⚠ အတုသံသယ
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '10px', fontWeight: item.scan_count > 1 ? 700 : 400, color: item.scan_count > 1 ? '#dc2626' : 'inherit' }}>
                      {item.scan_count} ကြိမ်
                    </td>
                    <td style={{ padding: '10px', textAlign: 'right' }}>
                      <button
                        onClick={() => handleToggleBottleStatus(item)}
                        style={{
                          padding: '5px 9px', borderRadius: '6px', border: '1px solid #e2e8f0', backgroundColor: '#fff',
                          color: item.status === 'revoked' ? '#15803d' : '#dc2626', fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                        }}
                      >
                        {item.status === 'revoked' ? 'ပြန်ဖွင့်' : 'ပိတ်မည်'}
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredHistory.length === 0 && (
                  <tr>
                    <td colSpan={7} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                      ရှာဖွေမှုနှင့် ကိုက်ညီသော မှတ်တမ်းမရှိပါ။
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 7: Brand Customization */}
        {activeTab === 'brand' && (
          <div style={{ backgroundColor: '#fff', padding: '28px', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
            <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Palette size={20} color={activeBrandColor} /> ကုမ္ပဏီ Brand Logo နှင့် အရောင် စိတ်ကြိုက်ပြင်ဆင်ရန်
            </h3>
            <p style={{ fontSize: '13px', color: '#64748b', marginBottom: '24px' }}>
              ဝယ်သူများ QR စကင်န်ဖတ်သည့်အခါ သင့်ကုမ္ပဏီ၏ Logo နှင့် Brand အရောင်ဖြင့် တရားဝင်ပုံစံ ပေါ်လာစေရန် ဤနေရာတွင် ပြင်ဆင်နိုင်ပါသည်။
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '28px', alignItems: 'start' }}>
              <form onSubmit={handleSaveBrandSettings}>
                <div style={{ marginBottom: '18px' }}>
                  <label style={labelStyle}>ကုမ္ပဏီ Logo ပုံ (Upload သို့မဟုတ် URL)</label>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '8px' }}>
                    <label
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px',
                        backgroundColor: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '8px',
                        fontSize: '13px', fontWeight: 600, cursor: 'pointer', color: '#334155',
                      }}
                    >
                      <Upload size={15} /> ပုံဖိုင်ရွေးမည် (200KB အောက်)
                      <input type="file" accept="image/png, image/jpeg, image/webp, image/svg+xml" onChange={handleLogoFileUpload} style={{ display: 'none' }} />
                    </label>
                    {brandLogoUrl && (
                      <button
                        type="button"
                        onClick={() => setBrandLogoUrl('')}
                        style={{ padding: '8px 12px', borderRadius: '8px', border: 'none', backgroundColor: '#fef2f2', color: '#dc2626', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                      >
                        Logo ဖယ်ရှားမည်
                      </button>
                    )}
                  </div>
                  <input
                    style={inputStyle}
                    placeholder="သို့မဟုတ် Logo Image URL (https://...)"
                    value={brandLogoUrl.startsWith('data:') ? '(Uploaded Image File)' : brandLogoUrl}
                    onChange={(e) => setBrandLogoUrl(e.target.value)}
                    readOnly={brandLogoUrl.startsWith('data:')}
                  />
                </div>

                <div style={{ marginBottom: '18px' }}>
                  <label style={labelStyle}>Brand အရောင် (Theme Color)</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <input
                      type="color"
                      value={brandColor}
                      onChange={(e) => setBrandColor(e.target.value)}
                      style={{ width: '48px', height: '40px', border: '1px solid #cbd5e1', borderRadius: '8px', cursor: 'pointer', padding: '2px' }}
                    />
                    <input
                      style={{ ...inputStyle, width: '120px', fontFamily: 'monospace', fontWeight: 600 }}
                      value={brandColor}
                      onChange={(e) => setBrandColor(e.target.value)}
                    />
                    <div style={{ display: 'flex', gap: '6px' }}>
                      {['#2563eb', '#b45309', '#991b1b', '#0f766e', '#1e293b'].map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setBrandColor(c)}
                          style={{ width: '24px', height: '24px', borderRadius: '50%', backgroundColor: c, border: brandColor === c ? '2px solid #000' : '1px solid #cbd5e1', cursor: 'pointer' }}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div style={{ marginBottom: '20px' }}>
                  <label style={labelStyle}>အတုတိုင်ကြားရန် Hotline ဖုန်းနံပါတ်</label>
                  <input
                    style={inputStyle}
                    placeholder="ဥပမာ - 09-777888999"
                    value={brandHotline}
                    onChange={(e) => setBrandHotline(e.target.value)}
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingBrand}
                  style={{ padding: '12px 24px', backgroundColor: brandColor, color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 600, fontSize: '14px', cursor: 'pointer' }}
                >
                  {savingBrand ? 'သိမ်းဆည်းနေပါသည်...' : 'Brand ပြင်ဆင်ချက် သိမ်းမည်'}
                </button>

                {brandMsg && (
                  <div style={{ marginTop: '14px', padding: '10px 12px', backgroundColor: '#f0fdf4', color: '#15803d', borderRadius: '8px', fontSize: '13px', fontWeight: 600 }}>
                    {brandMsg}
                  </div>
                )}
              </form>

              {/* Live Preview Card */}
              <div>
                <div style={{ fontSize: '12px', fontWeight: 600, color: '#64748b', marginBottom: '8px' }}>ဝယ်သူဖုန်းတွင် ပေါ်မည့်ပုံစံ (Live Preview)</div>
                <div style={{ borderRadius: '18px', overflow: 'hidden', border: `2px solid ${brandColor}`, boxShadow: '0 8px 20px rgba(0,0,0,0.06)', maxWidth: '300px' }}>
                  <div style={{ backgroundColor: brandColor, color: '#fff', padding: '20px', textAlign: 'center' }}>
                    {brandLogoUrl ? (
                      <div style={{ display: 'inline-block', backgroundColor: '#fff', padding: '6px', borderRadius: '12px', marginBottom: '10px' }}>
                        <img src={brandLogoUrl} alt="Logo Preview" style={{ height: '48px', maxWidth: '140px', objectFit: 'contain', display: 'block' }} />
                      </div>
                    ) : (
                      <KeyRound size={36} style={{ marginBottom: '6px' }} />
                    )}
                    <div style={{ fontWeight: 700, fontSize: '16px' }}>{tenant.company_name}</div>
                    <div style={{ fontSize: '12px', opacity: 0.9, marginTop: '2px' }}>နှစ်ထပ်လုံခြုံရေး စစ်ဆေးရန်</div>
                  </div>
                  <div style={{ padding: '16px', backgroundColor: '#fff', textAlign: 'center' }}>
                    <div style={{ padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1', letterSpacing: '8px', fontWeight: 700, color: '#94a3b8', marginBottom: '10px' }}>
                      ••••
                    </div>
                    <div style={{ padding: '10px', borderRadius: '8px', backgroundColor: brandColor, color: '#fff', fontWeight: 600, fontSize: '13px' }}>
                      PIN အတည်ပြုမည်
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function StatCard({ icon, label, value, bg }: { icon: React.ReactNode; label: string; value: number; bg: string }) {
  return (
    <div style={{ backgroundColor: '#fff', padding: '18px', borderRadius: '12px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '14px' }}>
      <div style={{ padding: '10px', borderRadius: '10px', backgroundColor: bg }}>{icon}</div>
      <div>
        <div style={{ fontSize: '12px', color: '#64748b' }}>{label}</div>
        <div style={{ fontSize: '22px', fontWeight: 700 }}>{value}</div>
      </div>
    </div>
  );
}

function TabButton({ active, onClick, icon, label, danger }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string; danger?: boolean }) {
  return (
    <button
      onClick={onClick}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        padding: '10px 14px',
        borderRadius: '8px',
        border: 'none',
        cursor: 'pointer',
        fontWeight: 600,
        fontSize: '13px',
        backgroundColor: active ? (danger ? '#dc2626' : '#0f172a') : danger ? '#fee2e2' : '#e2e8f0',
        color: active ? '#fff' : danger ? '#dc2626' : '#334155',
      }}
    >
      {icon} {label}
    </button>
  );
}

const labelStyle: React.CSSProperties = { display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' };
const inputStyle: React.CSSProperties = { width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', boxSizing: 'border-box' };
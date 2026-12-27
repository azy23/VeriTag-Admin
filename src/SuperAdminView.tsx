import { useState, useEffect, useCallback } from 'react';
import { createClient } from '@supabase/supabase-js';
import { supabase } from './supabaseClient';
import {
  Crown,
  Building2,
  PlusCircle,
  LogOut,
  Power,
  Plus,
  UserPlus,
  CheckCircle2,
  XCircle,
  Layers,
} from 'lucide-react';

interface Tenant {
  id: string;
  company_name: string;
  hotline: string;
  quota_limit: number;
  quota_used: number;
  is_active: boolean;
  created_at: string;
}

export default function SuperAdminView({ userEmail }: { userEmail: string }) {
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [loading, setLoading] = useState(true);

  // ၁။ ကုမ္ပဏီအသစ်ထည့်ရန် Form
  const [companyName, setCompanyName] = useState('');
  const [hotline, setHotline] = useState('');
  const [initialQuota, setInitialQuota] = useState(5000);
  const [saving, setSaving] = useState(false);

  // ၂။ Customer Login အကောင့်အသစ် ဖွင့်ရန် Form (UI ပေါ်မှ တိုက်ရိုက်)
  const [clientEmail, setClientEmail] = useState('');
  const [clientPassword, setClientPassword] = useState('');
  const [selectedTenantId, setSelectedTenantId] = useState('');
  const [creatingUser, setCreatingUser] = useState(false);
  const [userMsg, setUserMsg] = useState('');

  const loadTenants = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('tenants')
      .select('*')
      .order('created_at', { ascending: false });

    if (data) setTenants(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadTenants();
  }, [loadTenants]);

  // ကုမ္ပဏီ (Customer) အသစ်ထည့်ခြင်း
  const handleAddTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim()) return;
    setSaving(true);

    const { error } = await supabase.from('tenants').insert([
      {
        company_name: companyName.trim(),
        hotline: hotline.trim(),
        quota_limit: initialQuota,
        is_active: true,
      },
    ]);

    if (error) {
      alert('Error: ' + error.message);
    } else {
      setCompanyName('');
      setHotline('');
      setInitialQuota(5000);
      loadTenants();
    }
    setSaving(false);
  };

  // UI ပေါ်မှတိုက်ရိုက် Customer Email + Password အကောင့်ဖွင့်ပြီး ကုမ္ပဏီနှင့်ချိတ်ခြင်း
  const handleCreateClientAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientEmail.trim() || clientPassword.length < 6 || !selectedTenantId) {
      alert('Email မှန်ကန်စွာဖြည့်ပါ၊ Password အနည်းဆုံး ၆ လုံး ရှိရပါမည်။');
      return;
    }

    setCreatingUser(true);
    setUserMsg('');

    // Super Admin Session မပျက်စေရန် ယာယီ Client ဖြင့် User အသစ်ဆောက်ခြင်း
    const tempSupabase = createClient(
      import.meta.env.VITE_SUPABASE_URL,
      import.meta.env.VITE_SUPABASE_ANON_KEY,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          storageKey: 'veritag-temp-signup',
        },
      }
    );

    const { data: signUpData, error: signUpError } = await tempSupabase.auth.signUp({
      email: clientEmail.trim(),
      password: clientPassword,
    });

    if (signUpError || !signUpData.user) {
      alert('အကောင့်ဖွင့်ရာတွင် အမှားဖြစ်နေပါသည်: ' + (signUpError?.message || 'Unknown error'));
      setCreatingUser(false);
      return;
    }

    // RPC ဖြင့် Email Auto-Confirm လုပ်ပြီး ကုမ္ပဏီနှင့် ချိတ်ဆက်ခြင်း
    const { error: rpcError } = await supabase.rpc('confirm_and_link_client_user', {
      p_user_id: signUpData.user.id,
      p_tenant_id: selectedTenantId,
    });

    if (rpcError) {
      alert('ကုမ္ပဏီနှင့် ချိတ်ဆက်ရာတွင် အမှားဖြစ်နေပါသည်: ' + rpcError.message);
    } else {
      setUserMsg(`✓ ${clientEmail} အကောင့်ကို ဖွင့်ပြီး ကုမ္ပဏီနှင့် ချိတ်ဆက်ပြီးပါပြီ။`);
      setClientEmail('');
      setClientPassword('');
      setSelectedTenantId('');
    }
    setCreatingUser(false);
  };

  // Quota ထပ်တိုးပေးခြင်း (Top-up)
  const handleTopUp = async (tenant: Tenant) => {
    const amountStr = prompt(`${tenant.company_name} အတွက် QR Quota ဘယ်နှစ်ခု ထပ်တိုးပေးမလဲ?`, '5000');
    if (!amountStr) return;
    const amount = Number(amountStr);
    if (isNaN(amount) || amount <= 0) {
      alert('မှန်ကန်သော အရေအတွက် ရိုက်ထည့်ပါ။');
      return;
    }

    const { error } = await supabase
      .from('tenants')
      .update({ quota_limit: tenant.quota_limit + amount })
      .eq('id', tenant.id);

    if (error) alert('Error: ' + error.message);
    else loadTenants();
  };

  // အကောင့် ဖွင့်/ပိတ် (Active / Suspend)
  const handleToggleActive = async (tenant: Tenant) => {
    const action = tenant.is_active ? 'ရပ်ဆိုင်း (Suspend)' : 'ပြန်ဖွင့် (Activate)';
    if (!confirm(`${tenant.company_name} ကို ${action} လုပ်မှာ သေချာပါသလား?`)) return;

    const { error } = await supabase
      .from('tenants')
      .update({ is_active: !tenant.is_active })
      .eq('id', tenant.id);

    if (error) alert('Error: ' + error.message);
    else loadTenants();
  };

  const totalTenants = tenants.length;
  const activeTenants = tenants.filter((t) => t.is_active).length;
  const totalQRGenerated = tenants.reduce((sum, t) => sum + (t.quota_used || 0), 0);

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f8fafc', fontFamily: 'sans-serif', color: '#0f172a' }}>
      {/* Top Header */}
      <header style={{ backgroundColor: '#0f172a', color: '#fff', padding: '16px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ padding: '8px', backgroundColor: '#f59e0b', borderRadius: '10px', color: '#0f172a' }}>
            <Crown size={24} />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: '18px' }}>VeriTag Super Admin</div>
            <div style={{ fontSize: '12px', color: '#94a3b8' }}>SaaS Owner Dashboard • {userEmail}</div>
          </div>
        </div>
        <button
          onClick={() => supabase.auth.signOut()}
          style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '8px', border: '1px solid #334155', backgroundColor: '#1e293b', color: '#fff', cursor: 'pointer', fontSize: '13px' }}
        >
          <LogOut size={16} /> ထွက်မည်
        </button>
      </header>

      <main style={{ maxWidth: '1100px', margin: '0 auto', padding: '24px' }}>
        {/* Overview Stats */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '24px' }}>
          <StatCard icon={<Building2 color="#2563eb" />} label="စုစုပေါင်း Customer ကုမ္ပဏီ" value={totalTenants} bg="#eff6ff" />
          <StatCard icon={<CheckCircle2 color="#16a34a" />} label="လက်ရှိ Active ကုမ္ပဏီ" value={activeTenants} bg="#f0fdf4" />
          <StatCard icon={<Layers color="#7c3aed" />} label="စနစ်တစ်ခုလုံး ထုတ်ပြီး QR" value={totalQRGenerated} bg="#f5f3ff" />
        </div>

        {/* Forms Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px', marginBottom: '24px' }}>
          {/* ၁။ ကုမ္ပဏီအသစ်ထည့်ရန် */}
          <div style={{ backgroundColor: '#fff', padding: '24px', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
            <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: '8px', fontSize: '16px' }}>
              <PlusCircle size={20} color="#2563eb" /> ၁။ Customer ကုမ္ပဏီအသစ် ထည့်ရန်
            </h3>
            <form onSubmit={handleAddTenant}>
              <div style={{ marginBottom: '12px' }}>
                <label style={labelStyle}>ကုမ္ပဏီ / စက်ရုံအမည်</label>
                <input required style={inputStyle} placeholder="ဥပမာ - Mandalay Distillery Co., Ltd" value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '16px' }}>
                <div>
                  <label style={labelStyle}>Hotline ဖုန်းနံပါတ်</label>
                  <input style={inputStyle} placeholder="09-xxxxxxxxx" value={hotline} onChange={(e) => setHotline(e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>ကနဦး QR Quota</label>
                  <input type="number" min={100} style={inputStyle} value={initialQuota} onChange={(e) => setInitialQuota(Number(e.target.value))} />
                </div>
              </div>
              <button type="submit" disabled={saving} style={{ width: '100%', padding: '10px', backgroundColor: '#2563eb', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 600, cursor: 'pointer' }}>
                {saving ? 'သိမ်းနေပါသည်...' : '+ ကုမ္ပဏီအသစ် ထည့်မည်'}
              </button>
            </form>
          </div>

          {/* ၂။ Customer Login အကောင့် ဖွင့်ပေးရန် */}
          <div style={{ backgroundColor: '#fff', padding: '24px', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
            <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: '8px', fontSize: '16px' }}>
              <UserPlus size={20} color="#0f766e" /> ၂။ Customer Login အကောင့် ဖွင့်ပေးရန်
            </h3>
            <form onSubmit={handleCreateClientAccount}>
              <div style={{ marginBottom: '12px' }}>
                <label style={labelStyle}>ကုမ္ပဏီ ရွေးချယ်ပါ</label>
                <select required style={inputStyle} value={selectedTenantId} onChange={(e) => setSelectedTenantId(e.target.value)}>
                  <option value="">-- ကုမ္ပဏီ ရွေးချယ်ပါ --</option>
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>{t.company_name}</option>
                  ))}
                </select>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '16px' }}>
                <div>
                  <label style={labelStyle}>Login Email</label>
                  <input type="email" required style={inputStyle} placeholder="factory@company.com" value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>Password (အနည်းဆုံး ၆ လုံး)</label>
                  <input type="password" required minLength={6} style={inputStyle} placeholder="••••••••" value={clientPassword} onChange={(e) => setClientPassword(e.target.value)} />
                </div>
              </div>
              <button type="submit" disabled={creatingUser} style={{ width: '100%', padding: '10px', backgroundColor: '#0f766e', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 600, cursor: 'pointer' }}>
                {creatingUser ? 'အကောင့်ဖွင့်နေပါသည်...' : 'Login အကောင့် ဖွင့်ပေးမည်'}
              </button>
              {userMsg && (
                <div style={{ marginTop: '12px', padding: '10px', backgroundColor: '#f0fdf4', color: '#15803d', borderRadius: '8px', fontSize: '13px', fontWeight: 600 }}>
                  {userMsg}
                </div>
              )}
            </form>
          </div>
        </div>

        {/* Customer List Table */}
        <div style={{ backgroundColor: '#fff', padding: '24px', borderRadius: '14px', border: '1px solid #e2e8f0', overflowX: 'auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h3 style={{ margin: 0 }}>Customer ကုမ္ပဏီများ စာရင်း</h3>
            <button onClick={loadTenants} style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer', fontSize: '13px' }}>Refresh</button>
          </div>

          {loading ? (
            <p>ဖတ်နေပါသည်...</p>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #e2e8f0', textAlign: 'left', color: '#64748b' }}>
                  <th style={{ padding: '12px 10px' }}>ကုမ္ပဏီအမည်</th>
                  <th style={{ padding: '12px 10px' }}>Hotline</th>
                  <th style={{ padding: '12px 10px' }}>Quota သုံးစွဲမှု</th>
                  <th style={{ padding: '12px 10px' }}>အခြေအနေ</th>
                  <th style={{ padding: '12px 10px', textAlign: 'right' }}>စီမံခန့်ခွဲရန်</th>
                </tr>
              </thead>
              <tbody>
                {tenants.map((t) => {
                  const pct = Math.min(100, Math.round(((t.quota_used || 0) / (t.quota_limit || 1)) * 100));
                  return (
                    <tr key={t.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '12px 10px', fontWeight: 600 }}>{t.company_name}</td>
                      <td style={{ padding: '12px 10px', color: '#475569' }}>{t.hotline || '-'}</td>
                      <td style={{ padding: '12px 10px' }}>
                        <div style={{ fontWeight: 600, fontSize: '13px' }}>
                          {(t.quota_used || 0).toLocaleString()} / {(t.quota_limit || 0).toLocaleString()} ({pct}%)
                        </div>
                        <div style={{ width: '120px', height: '6px', backgroundColor: '#e2e8f0', borderRadius: '99px', marginTop: '4px', overflow: 'hidden' }}>
                          <div style={{ width: `${pct}%`, height: '100%', backgroundColor: pct > 90 ? '#dc2626' : '#2563eb' }} />
                        </div>
                      </td>
                      <td style={{ padding: '12px 10px' }}>
                        {t.is_active ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 10px', borderRadius: '99px', backgroundColor: '#dcfce7', color: '#15803d', fontSize: '12px', fontWeight: 600 }}>
                            <CheckCircle2 size={14} /> Active
                          </span>
                        ) : (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 10px', borderRadius: '99px', backgroundColor: '#fee2e2', color: '#dc2626', fontSize: '12px', fontWeight: 600 }}>
                            <XCircle size={14} /> Suspended
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '12px 10px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '8px' }}>
                          <button
                            onClick={() => handleTopUp(t)}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 10px', borderRadius: '6px', border: 'none', backgroundColor: '#eff6ff', color: '#2563eb', fontWeight: 600, fontSize: '12px', cursor: 'pointer' }}
                          >
                            <Plus size={14} /> Quota တိုး
                          </button>
                          <button
                            onClick={() => handleToggleActive(t)}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 10px', borderRadius: '6px', border: 'none', backgroundColor: t.is_active ? '#fef2f2' : '#f0fdf4', color: t.is_active ? '#dc2626' : '#15803d', fontWeight: 600, fontSize: '12px', cursor: 'pointer' }}
                          >
                            <Power size={14} /> {t.is_active ? 'ပိတ်မည်' : 'ဖွင့်မည်'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </main>
    </div>
  );
}

function StatCard({ icon, label, value, bg }: { icon: React.ReactNode; label: string; value: number; bg: string }) {
  return (
    <div style={{ backgroundColor: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '16px' }}>
      <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: bg }}>{icon}</div>
      <div>
        <div style={{ fontSize: '13px', color: '#64748b' }}>{label}</div>
        <div style={{ fontSize: '24px', fontWeight: 700 }}>{value.toLocaleString()}</div>
      </div>
    </div>
  );
}

const labelStyle: React.CSSProperties = { display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' };
const inputStyle: React.CSSProperties = { width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', boxSizing: 'border-box' };
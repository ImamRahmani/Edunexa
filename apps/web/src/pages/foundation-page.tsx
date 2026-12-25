import { useCallback, useEffect, useState } from 'react';
import { BookOpen, Clock, Database, HardDrive, RefreshCw, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SoftCardTable, type SoftCardTableColumn } from '@/components/shared/soft-card-table';
import { StatusBadge, type StatusBadgeVariant } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CardSkeleton } from '@/components/ui/skeleton';
import { BackofficeLayout } from '@/layouts/backoffice-layout';
import { apiClient } from '@/lib/api-client';
import { parseApiError } from '@/lib/api-error';

interface HealthPayload {
  status: 'ok' | 'degraded';
  service: string;
  database: 'up' | 'down';
  storage: 'ready' | 'unavailable';
  serverTimeUtc: string;
  serverTimeWita: string;
  witaDate: string;
}

interface ProgramPreviewRow {
  id: string;
  name: string;
  category: string;
  statusLabel: string;
  statusVariant: StatusBadgeVariant;
}

const FOUNDATION_PROGRAMS: ProgramPreviewRow[] = [
  { id: 'sd', name: 'SD', category: 'Akademik Dasar', statusLabel: 'Aktif', statusVariant: 'success' },
  { id: 'smp', name: 'SMP', category: 'Akademik Menengah', statusLabel: 'Aktif', statusVariant: 'success' },
  { id: 'sma', name: 'SMA', category: 'Akademik Lanjutan', statusLabel: 'Aktif', statusVariant: 'success' },
  {
    id: 'bahasa-inggris',
    name: 'Bahasa Inggris',
    category: 'Bahasa',
    statusLabel: 'Terbit',
    statusVariant: 'success',
  },
  { id: 'ielts', name: 'IELTS', category: 'Persiapan Tes', statusLabel: 'Menunggu', statusVariant: 'warning' },
];

const COLUMNS: SoftCardTableColumn<ProgramPreviewRow>[] = [
  {
    key: 'name',
    header: 'Program',
    render: (row) => <span className="font-semibold text-text-primary">{row.name}</span>,
  },
  {
    key: 'category',
    header: 'Kategori',
    render: (row) => <span className="text-text-secondary">{row.category}</span>,
  },
  {
    key: 'status',
    header: 'Contoh Status',
    render: (row) => <StatusBadge variant={row.statusVariant} label={row.statusLabel} />,
  },
];

export function FoundationPage() {
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [loadingHealth, setLoadingHealth] = useState(true);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [tablePreviewMode, setTablePreviewMode] = useState<'data' | 'loading' | 'empty' | 'error'>('data');

  const fetchHealth = useCallback(async () => {
    setLoadingHealth(true);
    setHealthError(null);
    try {
      const response = await apiClient.get<HealthPayload>('/health');
      setHealth(response.data);
    } catch (err) {
      setHealthError(parseApiError(err).message);
    } finally {
      setLoadingHealth(false);
    }
  }, []);

  useEffect(() => {
    void fetchHealth();
  }, [fetchHealth]);

  return (
    <BackofficeLayout
      title="Fondasi Panel Web"
      subtitle="Milestone 1 · TASK-004 — Design System, UI States & Konektivitas API"
      actions={
        <>
          <Button variant="outline" size="pill" onClick={() => void fetchHealth()}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Muat Ulang Status
          </Button>
          <Button asChild size="pill">
            <Link to="/login">Pratinjau Login (WEB-01)</Link>
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        {/* Kartu Status Sistem Nyata (/api/v1/health) */}
        <section aria-label="Status infrastruktur backend">
          {loadingHealth ? (
            <div className="grid grid-cols-4 gap-5">
              <CardSkeleton lines={2} />
              <CardSkeleton lines={2} />
              <CardSkeleton lines={2} />
              <CardSkeleton lines={2} />
            </div>
          ) : healthError ? (
            <Card className="border-red-200 p-6">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-text-primary">
                    Gagal menghubungi API Backend
                  </h2>
                  <p className="mt-1 text-sm text-text-secondary">{healthError}</p>
                </div>
                <Button variant="outline" size="pill" onClick={() => void fetchHealth()}>
                  Coba Lagi
                </Button>
              </div>
            </Card>
          ) : (
            <div className="grid grid-cols-4 gap-5">
              <Card className="p-5">
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-control bg-category-blueBg text-category-blueIcon">
                    <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <StatusBadge
                    variant={health?.status === 'ok' ? 'success' : 'danger'}
                    label={health?.status === 'ok' ? 'Sehat' : 'Terganggu'}
                  />
                </div>
                <p className="mt-4 text-xs font-medium text-text-secondary">Status API</p>
                <p className="mt-0.5 text-lg font-bold text-text-primary">
                  {health?.service ?? 'edunexa-api'}
                </p>
              </Card>

              <Card className="p-5">
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-control bg-category-purpleBg text-category-purpleIcon">
                    <Database className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <StatusBadge
                    variant={health?.database === 'up' ? 'success' : 'danger'}
                    label={health?.database === 'up' ? 'Terhubung' : 'Terputus'}
                  />
                </div>
                <p className="mt-4 text-xs font-medium text-text-secondary">Database MySQL 8.0</p>
                <p className="mt-0.5 text-lg font-bold text-text-primary">InnoDB · UTC</p>
              </Card>

              <Card className="p-5">
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-control bg-category-pinkBg text-category-pinkIcon">
                    <HardDrive className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <StatusBadge
                    variant={health?.storage === 'ready' ? 'success' : 'danger'}
                    label={health?.storage === 'ready' ? 'Siap' : 'Tidak Siap'}
                  />
                </div>
                <p className="mt-4 text-xs font-medium text-text-secondary">Volume Penyimpanan</p>
                <p className="mt-0.5 text-lg font-bold text-text-primary">edunexa_storage</p>
              </Card>

              <Card className="p-5">
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-control bg-category-yellowBg text-category-yellowIcon">
                    <Clock className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <StatusBadge variant="neutral" label="WITA (UTC+8)" />
                </div>
                <p className="mt-4 text-xs font-medium text-text-secondary">Tanggal Server WITA</p>
                <p className="mt-0.5 text-lg font-bold text-text-primary">
                  {health?.witaDate ?? '-'}
                </p>
              </Card>
            </div>
          )}
        </section>

        {/* Pratinjau Semantic Badges & Soft-Card Table UI States */}
        <section className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Komponen Standar UI States & Soft-Card Table</CardTitle>
                <CardDescription>
                  Seluruh layar Panel Web menggunakan pola Loading, Empty, Error, dan Status Badge
                  WCAG 2.1 AA yang konsisten.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                {(['data', 'loading', 'empty', 'error'] as const).map((mode) => (
                  <Button
                    key={mode}
                    size="sm"
                    variant={tablePreviewMode === mode ? 'default' : 'outline'}
                    onClick={() => setTablePreviewMode(mode)}
                  >
                    {mode === 'data'
                      ? 'Data'
                      : mode === 'loading'
                        ? 'Memuat'
                        : mode === 'empty'
                          ? 'Kosong'
                          : 'Error'}
                  </Button>
                ))}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge variant="success" label="Aktif / Terbit" />
                <StatusBadge variant="warning" label="Menunggu Persetujuan" />
                <StatusBadge variant="danger" label="Ditolak / Lemah" />
                <StatusBadge variant="live" label="LIVE" />
                <StatusBadge variant="neutral" label="Draf / Arsip" />
              </div>

              <SoftCardTable
                columns={COLUMNS}
                data={tablePreviewMode === 'empty' ? [] : FOUNDATION_PROGRAMS}
                rowKey={(row) => row.id}
                loading={tablePreviewMode === 'loading'}
                error={
                  tablePreviewMode === 'error'
                    ? 'Tidak dapat mengambil data dari server. Silakan periksa koneksi Anda.'
                    : null
                }
                onRetry={() => setTablePreviewMode('data')}
                emptyTitle="Belum ada program tersedia"
                emptyDescription="Program belajar akan tampil di sini setelah ditambahkan oleh Admin."
                emptyAction={
                  <Button size="pill" variant="soft" onClick={() => setTablePreviewMode('data')}>
                    <BookOpen className="h-4 w-4" aria-hidden="true" />
                    Tampilkan Data Contoh
                  </Button>
                }
              />
            </CardContent>
          </Card>
        </section>
      </div>
    </BackofficeLayout>
  );
}

import * as React from 'react';
import {
  ArrowRight,
  BookOpen,
  Clock,
  FileQuestion,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  Users,
  Video,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ErrorState } from '@/components/shared/error-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CardSkeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/auth-context';
import { BackofficeLayout } from '@/layouts/backoffice-layout';
import { parseApiError } from '@/lib/api-error';
import { usersApi, type BackofficeDashboardResponse } from '@/lib/users-api';

interface MetricCardItem {
  label: string;
  value: number;
  helper: string;
  icon: React.ComponentType<{ className?: string }>;
  iconBg: string;
  iconColor: string;
  to?: string;
}

/**
 * WEB-02 — Ringkasan Operasional sesuai peran (Admin vs Tentor).
 */
export function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = React.useState<BackofficeDashboardResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const loadDashboard = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await usersApi.getDashboard();
      setData(res);
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const metricCards = React.useMemo<MetricCardItem[]>(() => {
    if (!data) return [];

    if (data.role === 'ADMIN') {
      return [
        {
          label: 'Murid Menunggu Persetujuan',
          value: data.metrics.pendingStudentsCount,
          helper: 'Pendaftar baru perlu ditinjau Admin',
          icon: Clock,
          iconBg: 'bg-accent-yellowBg',
          iconColor: 'text-accent-yellowIcon',
          to: '/users/students?status=PENDING',
        },
        {
          label: 'Murid Aktif',
          value: data.metrics.activeStudentsCount,
          helper: 'Akun aktif mengakses aplikasi Android',
          icon: Users,
          iconBg: 'bg-status-successBg',
          iconColor: 'text-status-successIcon',
          to: '/users/students?status=ACTIVE',
        },
        {
          label: 'Total Materi Terbit',
          value: data.metrics.publishedMaterialsCount,
          helper: 'Video YouTube & Modul PDF berstatus Terbit',
          icon: BookOpen,
          iconBg: 'bg-accent-blueBg',
          iconColor: 'text-accent-blueIcon',
          to: '/catalog/materials',
        },
        {
          label: 'Live Class Mendatang',
          value: data.metrics.upcomingLiveClassesCount,
          helper: 'Jadwal sesi Zoom aktif (acuan WITA)',
          icon: Video,
          iconBg: 'bg-accent-purpleBg',
          iconColor: 'text-accent-purpleIcon',
          to: '/live-classes',
        },
      ];
    }

    return [
      {
        label: 'Materi Saya',
        value: data.metrics.myMaterialsCount,
        helper: 'Total Video YouTube & PDF yang Anda buat',
        icon: BookOpen,
        iconBg: 'bg-accent-blueBg',
        iconColor: 'text-accent-blueIcon',
        to: '/catalog/materials',
      },
      {
        label: 'Soal Saya',
        value: data.metrics.myQuestionsCount,
        helper: 'Butir soal aktif di Bank Soal milik Anda',
        icon: FileQuestion,
        iconBg: 'bg-accent-pinkBg',
        iconColor: 'text-accent-pinkIcon',
        to: '/questions',
      },
      {
        label: 'Live Class Mendatang',
        value: data.metrics.upcomingLiveClassesCount,
        helper: 'Jadwal sesi Zoom aktif (acuan WITA)',
        icon: Video,
        iconBg: 'bg-accent-yellowBg',
        iconColor: 'text-accent-yellowIcon',
        to: '/live-classes',
      },
    ];
  }, [data]);

  return (
    <BackofficeLayout
      title={`Halo, ${user?.fullName ?? 'Pengelola'}`}
      subtitle={
        user?.role === 'ADMIN'
          ? 'Ringkasan operasional utama Edunexa Home (WEB-02)'
          : 'Ringkasan konten dan jadwal pengajaran Anda (WEB-02)'
      }
      actions={
        <div className="flex items-center gap-3">
          {data ? (
            <StatusBadge variant="neutral" label={`WITA ${data.witaDate}`} />
          ) : null}
          <Button variant="outline" size="sm" onClick={loadDashboard} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Muat Ulang
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {loading ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
            {user?.role === 'ADMIN' ? <CardSkeleton /> : null}
          </div>
        ) : error ? (
          <ErrorState
            title="Gagal memuat ringkasan operasional"
            message={error}
            onRetry={loadDashboard}
          />
        ) : (
          <section
            aria-label="Metrik ringkasan operasional"
            className={
              data?.role === 'ADMIN'
                ? 'grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4'
                : 'grid grid-cols-1 gap-5 md:grid-cols-3'
            }
          >
            {metricCards.map((card) => {
              const Icon = card.icon;
              return (
                <Card key={card.label} className="transition-shadow hover:shadow-md">
                  <CardContent className="p-6">
                    <div className="flex items-start justify-between gap-3">
                      <div
                        className={`flex h-11 w-11 items-center justify-center rounded-control ${card.iconBg} ${card.iconColor}`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      {card.to ? (
                        <Link
                          to={card.to}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-brand-500 hover:text-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                        >
                          Buka
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      ) : null}
                    </div>
                    <p className="mt-4 text-3xl font-bold tracking-tight text-text-primary">
                      {card.value}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-text-primary">{card.label}</p>
                    <p className="mt-0.5 text-xs text-text-secondary">{card.helper}</p>
                  </CardContent>
                </Card>
              );
            })}
          </section>
        )}

        {/* Pintasan Cepat & Info Hak Akses */}
        {user?.role === 'ADMIN' ? (
          <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Pintasan Manajemen Akun</CardTitle>
                <CardDescription>
                  Tinjau pendaftaran murid baru, atur akses multi-program, atau kelola akun tentor.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-3">
                <Button asChild size="pill">
                  <Link to="/users/students">
                    <Users className="h-4 w-4" aria-hidden="true" />
                    Manajemen Murid
                  </Link>
                </Button>
                <Button asChild variant="outline" size="pill">
                  <Link to="/users/tentors">
                    <UserCheck className="h-4 w-4" aria-hidden="true" />
                    Manajemen Tentor
                  </Link>
                </Button>
                <Button asChild variant="outline" size="pill">
                  <Link to="/live-classes">
                    <Video className="h-4 w-4" aria-hidden="true" />
                    Jadwal Live Class
                  </Link>
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-brand-500" aria-hidden="true" />
                  Kebijakan Akses &amp; Waktu WITA
                </CardTitle>
                <CardDescription>
                  Ringkasan aturan operasional yang aktif di sistem Edunexa Home.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-text-secondary">
                <p>
                  • Penonaktifan akun atau reset kata sandi langsung memutus sesi login aktif
                  pengguna pada permintaan berikutnya.
                </p>
                <p>
                  • Seluruh kuota harian kuis (`3×/hari`) dan jadwal Live Class mengacu pada zona
                  waktu <strong className="text-text-primary">WITA (UTC+8)</strong>.
                </p>
              </CardContent>
            </Card>
          </section>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-brand-500" aria-hidden="true" />
                Ruang Kerja Tentor
              </CardTitle>
              <CardDescription>
                Akses Anda difokuskan pada penyusunan Bab/Topik, Video YouTube, Modul PDF, Bank
                Soal, Paket Latihan, dan Jadwal Live Class.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-text-secondary">
              <p>
                • Anda dapat menautkan materi dan soal ke Topik mana pun yang tersedia, serta
                mengubah atau menghapus konten yang Anda buat sendiri.
              </p>
              <div className="flex flex-wrap gap-2.5 pt-1">
                <Button asChild size="pill">
                  <Link to="/catalog/topics">Kelola Bab / Topik</Link>
                </Button>
                <Button asChild variant="outline" size="pill">
                  <Link to="/catalog/materials">Kelola Video &amp; PDF</Link>
                </Button>
                <Button asChild variant="outline" size="pill">
                  <Link to="/questions">Bank Soal</Link>
                </Button>
                <Button asChild variant="outline" size="pill">
                  <Link to="/quiz-packages">Paket Latihan</Link>
                </Button>
                <Button asChild variant="outline" size="pill">
                  <Link to="/live-classes">Jadwal Live Class</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </BackofficeLayout>
  );
}

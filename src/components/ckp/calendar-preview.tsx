"use client";

import React, { useState, useMemo } from 'react';
import type { CKPEntry } from '@/types/database';
import {
  calculateCalendarCoverage,
  formatIndonesianFullDate,
  formatEntryDateRange,
  type CalendarDay,
} from '@/lib/ckp-calendar-utils';
import { SikapIcon } from '@/components/ui/sikap-icon';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';

interface CalendarPreviewProps {
  bulan: number | string;
  tahun: number;
  entries: Partial<CKPEntry>[];
  hideDataDukung?: boolean;
}

const WEEK_HEADER = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

export function CalendarPreview({ bulan, tahun, entries, hideDataDukung }: CalendarPreviewProps) {
  const isTriwulan = typeof bulan === 'string' && bulan.startsWith('T');
  const triwulanMonths: Record<string, number[]> = {
    T1: [1, 2, 3],
    T2: [4, 5, 6],
    T3: [7, 8, 9],
    T4: [10, 11, 12],
  };
  const monthsInTriwulan = isTriwulan ? (triwulanMonths[bulan as string] || [1, 2, 3]) : [];

  const [selectedBulan, setSelectedBulan] = useState<number>(
    isTriwulan ? monthsInTriwulan[monthsInTriwulan.length - 1] : Number(bulan)
  );
  const [selectedDay, setSelectedDay] = useState<CalendarDay | null>(null);

  const effectiveBulan = isTriwulan ? selectedBulan : Number(bulan);

  const coverage = useMemo(() => {
    return calculateCalendarCoverage(effectiveBulan, tahun, entries);
  }, [effectiveBulan, tahun, entries]);

  const { period, months, totalWorkDays, filledWorkDays, emptyWorkDays } = coverage;

  return (
    <div className="space-y-4">
      {isTriwulan && (
        <div className="flex items-center gap-2 pb-2" style={{ borderBottom: '1px solid var(--garis)' }}>
          <span className="text-[12.5px] font-medium" style={{ color: 'var(--sekunder)' }}>
            Bulan
          </span>
          <div className="view-toggle">
            {monthsInTriwulan.map((m) => {
              const mName = [
                '', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
                'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
              ][m];
              const isActive = selectedBulan === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => setSelectedBulan(m)}
                  className={`view-toggle-btn !h-7 !px-2.5 !text-[12px] ${isActive ? 'active' : ''}`}
                >
                  {mName}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Header ringkas */}
      <div
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-2"
        style={{ borderBottom: '1px solid var(--garis)' }}
      >
        <div className="flex items-center gap-2">
          <SikapIcon name="calendar" size={16} style={{ color: 'var(--aksen-tinta)' }} />
          <span className="text-[14px] font-semibold" style={{ color: 'var(--tinta)' }}>
            Kalender hari kerja
          </span>
          <span className="text-[12.5px]" style={{ color: 'var(--redup)' }}>
            ({period.periodLabel})
          </span>
        </div>

        <div className="flex items-center gap-2 text-[12.5px]">
          <span className="angka-tabular" style={{ color: 'var(--sekunder)' }}>
            {filledWorkDays}/{totalWorkDays} hari kerja terisi
          </span>
          {emptyWorkDays.length > 0 ? (
            <span
              className="angka-tabular inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium text-[11.5px]"
              style={{ background: 'var(--peringatan-lembut)', color: 'var(--peringatan-tinta)' }}
            >
              {emptyWorkDays.length} belum terisi
            </span>
          ) : (
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium text-[11.5px]"
              style={{ background: 'var(--ok-lembut)', color: 'var(--ok-tinta)' }}
            >
              <SikapIcon name="check" size={12} />
              <span>Lengkap</span>
            </span>
          )}
        </div>
      </div>

      {/* Grid kalender per bulan */}
      <div className={`grid gap-4 ${months.length > 1 ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'}`}>
        {months.map((m) => (
          <div
            key={`${m.year}-${m.month}`}
            className="rounded-[14px] overflow-hidden"
            style={{ background: 'var(--permukaan)', border: '1px solid var(--garis)' }}
          >
            <div
              className="px-4 py-2.5 flex items-center justify-between"
              style={{ borderBottom: '1px solid var(--garis)', background: 'var(--permukaan-halus)' }}
            >
              <div>
                <span className="font-semibold text-[13.5px]" style={{ color: 'var(--tinta)' }}>
                  {m.monthName} {m.year}
                </span>
                <span className="ml-2 text-[12px]" style={{ color: 'var(--redup)' }}>
                  ({m.periodSubtitle.replace('Periode: ', '')})
                </span>
              </div>
              <span className="angka-tabular text-[12px]" style={{ color: 'var(--sekunder)' }}>
                {m.filledWorkDaysInPeriod}/{m.workDaysInPeriod} hari
              </span>
            </div>

            <div className="grid grid-cols-7 text-center py-2" style={{ borderBottom: '1px solid var(--garis)' }}>
              {WEEK_HEADER.map((dayName, idx) => (
                <span
                  key={dayName}
                  className="text-[11.5px] font-medium"
                  style={{ color: idx >= 5 ? 'var(--redup)' : 'var(--sekunder)' }}
                >
                  {dayName}
                </span>
              ))}
            </div>

            <div className="p-2 grid grid-cols-7 gap-1.5">
              {m.calendarWeeks.flat().map((day, idx) => {
                if (!day.isInPeriod) {
                  return (
                    <div
                      key={idx}
                      className="min-h-[66px] rounded-[8px] p-1.5 flex flex-col justify-start opacity-30 select-none"
                      style={{ background: 'var(--permukaan-halus)' }}
                    >
                      <span className="angka-tabular text-[12px] font-medium" style={{ color: 'var(--redup)' }}>
                        {day.dayOfMonth}
                      </span>
                    </div>
                  );
                }

                if (day.isWeekend) {
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedDay(day)}
                      className="min-h-[66px] min-w-0 overflow-hidden rounded-[8px] p-1.5 text-left flex flex-col justify-between transition-[border-color,background-color] duration-150 cursor-pointer hover:border-[var(--garis-kuat)]"
                      style={{
                        background: day.hasActivities ? 'var(--permukaan)' : 'var(--permukaan-halus)',
                        border: day.hasActivities ? '1px solid var(--garis)' : '1px dashed var(--garis)',
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <span className="angka-tabular text-[12px] font-medium" style={{ color: 'var(--redup)' }}>
                          {day.dayOfMonth}
                        </span>
                        {day.hasActivities && (
                          <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--aksen-cerah)' }} />
                        )}
                      </div>
                      {day.hasActivities ? (
                        <span className="angka-tabular text-[10.5px] font-medium truncate" style={{ color: 'var(--aksen-tinta)' }}>
                          {day.activities.length} keg
                        </span>
                      ) : (
                        <span className="text-[10.5px]" style={{ color: 'var(--redup)' }}>
                          Libur
                        </span>
                      )}
                    </button>
                  );
                }

                if (day.isMissingWorkDay) {
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedDay(day)}
                      className="min-h-[66px] min-w-0 overflow-hidden rounded-[8px] p-1.5 text-left flex flex-col justify-between transition-[border-color,background-color] duration-150 cursor-pointer"
                      style={{
                        background: 'var(--peringatan-lembut)',
                        border: '1px solid transparent',
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <span className="angka-tabular text-[12px] font-semibold" style={{ color: 'var(--peringatan-tinta)' }}>
                          {day.dayOfMonth}
                        </span>
                      </div>
                      <div className="space-y-0.5">
                        <span
                          className="inline-flex items-center text-[10.5px] font-medium px-1.5 py-0.5 rounded-[5px]"
                          style={{ background: 'var(--permukaan)', color: 'var(--peringatan-tinta)' }}
                        >
                          Kosong
                        </span>
                        {day.holidayName && (
                          <span
                            className="block text-[9.5px] truncate"
                            style={{ color: 'var(--peringatan-tinta)' }}
                            title={day.holidayName}
                          >
                            {day.holidayName}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedDay(day)}
                    className="min-h-[66px] min-w-0 overflow-hidden rounded-[8px] p-1.5 text-left flex flex-col justify-between transition-[border-color,background-color] duration-150 cursor-pointer hover:border-[var(--garis-kuat)]"
                    style={{ background: 'var(--permukaan)', border: '1px solid var(--garis)' }}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="angka-tabular text-[12px] font-semibold" style={{ color: 'var(--tinta)' }}>
                        {day.dayOfMonth}
                      </span>
                      <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--aksen-cerah)' }} />
                    </div>
                    <div className="space-y-0.5 min-w-0 w-full">
                      <span className="angka-tabular text-[10.5px] font-medium block truncate" style={{ color: 'var(--aksen-tinta)' }}>
                        {day.activities.length} kegiatan
                      </span>
                      {day.activities[0]?.kegiatan && (
                        <p className="text-[10.5px] truncate leading-tight" style={{ color: 'var(--sekunder)' }}>
                          {String(day.activities[0].kegiatan)}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Legenda */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-[12px]" style={{ color: 'var(--sekunder)' }}>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full inline-block" style={{ background: 'var(--aksen-cerah)' }} />
            <span>Terisi</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full inline-block" style={{ background: 'var(--peringatan)' }} />
            <span>Belum ada kegiatan</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full inline-block" style={{ background: 'var(--garis-input)' }} />
            <span>Akhir pekan</span>
          </div>
        </div>
        <span className="text-[11.5px]" style={{ color: 'var(--redup)' }}>
          Klik tanggal untuk rincian kegiatan
        </span>
      </div>

      {/* Modal rincian tanggal */}
      <Dialog open={!!selectedDay} onClose={() => setSelectedDay(null)}>
        <DialogContent className="max-w-xl max-h-[85vh] overflow-y-auto">
          {selectedDay && (
            <>
              <DialogHeader>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <DialogTitle>{formatIndonesianFullDate(selectedDay.dateStr)}</DialogTitle>
                    <DialogDescription>
                      {selectedDay.isWorkDay ? 'Hari kerja' : 'Akhir pekan'}
                      {selectedDay.holidayName ? ` — Libur: ${selectedDay.holidayName}` : ''}
                    </DialogDescription>
                  </div>

                  {selectedDay.isMissingWorkDay ? (
                    <span
                      className="text-[12px] px-2.5 py-0.5 rounded-full font-medium"
                      style={{ background: 'var(--peringatan-lembut)', color: 'var(--peringatan-tinta)' }}
                    >
                      Belum terisi
                    </span>
                  ) : selectedDay.hasActivities ? (
                    <span
                      className="angka-tabular text-[12px] px-2.5 py-0.5 rounded-full font-medium"
                      style={{ background: 'var(--aksen-lembut)', color: 'var(--aksen-tinta)' }}
                    >
                      {selectedDay.activities.length} kegiatan
                    </span>
                  ) : null}
                </div>
              </DialogHeader>

              <div className="px-6 pb-6 pt-2 space-y-2.5">
                {selectedDay.activities.length > 0 ? (
                  selectedDay.activities.map((act, i) => {
                    const isRange =
                      act.tanggal_mulai && act.tanggal_selesai && act.tanggal_mulai !== act.tanggal_selesai;
                    return (
                      <div
                        key={i}
                        className="p-3.5 rounded-[12px] space-y-1.5"
                        style={{ background: 'var(--permukaan-halus)' }}
                      >
                        {act.rencana_kinerja && (
                          <span
                            className="inline-block text-[11.5px] font-medium px-2 py-0.5 rounded-[6px]"
                            style={{ background: 'var(--aksen-lembut)', color: 'var(--aksen-tinta)' }}
                          >
                            {act.rencana_kinerja}
                          </span>
                        )}
                        <p className="text-[13.5px] font-medium leading-snug" style={{ color: 'var(--tinta)' }}>
                          {act.kegiatan || '—'}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px]" style={{ color: 'var(--sekunder)' }}>
                          <span>Rentang: {formatEntryDateRange(act)}</span>
                          {isRange && (
                            <span style={{ color: 'var(--aksen-tinta)' }}>Multi-hari</span>
                          )}
                          {act.progres !== undefined && (
                            <span className="angka-tabular">Progres: {Number(act.progres || 0).toFixed(0)}%</span>
                          )}
                          {(act.jam_mulai || act.jam_selesai) && (
                            <span className="angka-tabular">
                              Waktu: {act.jam_mulai || '—'} s.d. {act.jam_selesai || '—'}
                            </span>
                          )}
                          {!hideDataDukung && act.data_dukung && String(act.data_dukung).startsWith('http') && (
                            <a
                              href={String(act.data_dukung)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 hover:underline"
                              style={{ color: 'var(--aksen-tinta)' }}
                            >
                              <SikapIcon name="external" size={12} />
                              <span>Bukti</span>
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div
                    className="py-6 px-4 text-center rounded-[12px] text-[13px]"
                    style={{ background: 'var(--permukaan-halus)', color: 'var(--sekunder)' }}
                  >
                    <p className="font-medium" style={{ color: 'var(--tinta)' }}>
                      Tidak ada catatan kegiatan pada tanggal ini
                    </p>
                    <p className="mt-1 text-[12px]" style={{ color: 'var(--redup)' }}>
                      Bila tanggal ini hari libur nasional atau cuti bersama, CKP tetap sah untuk dikirim.
                    </p>
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

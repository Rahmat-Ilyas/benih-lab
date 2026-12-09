import React, { useRef, useState } from 'react';
import { Camera, Check, Loader2, Trash2, Upload, X } from 'lucide-react';
import type { Project, TransactionCategory, TransactionKind } from '../types';
import {
  compressImageToBase64,
  parseReceiptWithAi,
  type ParsedReceiptTransaction,
} from '../lib/aiService';
import { formatIDR, getTodayISO } from '../lib/calculations';
import { CATEGORIES } from '../lib/presets';
import type { SaveTransactionInput } from '../lib/firestoreService';

interface SmartReceiptModalProps {
  isOpen: boolean;
  project: Project;
  onClose: () => void;
  onSaveBatch: (items: SaveTransactionInput[]) => Promise<void>;
}

interface EditableDraft extends ParsedReceiptTransaction {
  draftId: string;
  selected: boolean;
}

export function SmartReceiptModal({
  isOpen,
  project,
  onClose,
  onSaveBatch,
}: SmartReceiptModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [textInput, setTextInput] = useState('');
  const [imageBase64, setImageBase64] = useState('');
  const [imageMimeType, setImageMimeType] = useState('');
  const [imagePreview, setImagePreview] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [summaryNote, setSummaryNote] = useState('');
  const [drafts, setDrafts] = useState<EditableDraft[]>([]);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const resetAll = () => {
    setTextInput('');
    setImageBase64('');
    setImageMimeType('');
    setImagePreview('');
    setSummaryNote('');
    setDrafts([]);
    setError(null);
  };

  const handleClose = () => {
    resetAll();
    onClose();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const compressed = await compressImageToBase64(file);
      setImageBase64(compressed.base64);
      setImageMimeType(compressed.mimeType);
      setImagePreview(compressed.previewUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat foto nota.');
    } finally {
      e.target.value = '';
    }
  };

  const handleAnalyze = async () => {
    if (!textInput.trim() && !imageBase64) {
      setError('Unggah foto nota atau tuliskan catatan belanja/panen terlebih dahulu.');
      return;
    }

    setAnalyzing(true);
    setError(null);
    try {
      const result = await parseReceiptWithAi({
        text: textInput,
        imageBase64,
        imageMimeType,
        project,
        defaultDate: getTodayISO(),
      });

      setSummaryNote(result.summaryNote);
      if (result.transactions.length === 0) {
        setError(
          'AI tidak menemukan nominal transaksi yang jelas. Pastikan foto nota terang atau lengkapi catatan nominal Rupiah.'
        );
        setDrafts([]);
      } else {
        setDrafts(
          result.transactions.map((t, idx) => ({
            ...t,
            draftId: `draft-${Date.now()}-${idx}`,
            selected: true,
          }))
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menganalisis nota dengan AI.');
    } finally {
      setAnalyzing(false);
    }
  };

  const updateDraft = (
    draftId: string,
    field: keyof EditableDraft,
    value: string | number | boolean
  ) => {
    setDrafts((prev) =>
      prev.map((d) => {
        if (d.draftId !== draftId) return d;
        const next = { ...d, [field]: value };
        if (field === 'quantity' || field === 'unitPrice') {
          const qty = Number(next.quantity) || 0;
          const up = Number(next.unitPrice) || 0;
          if (qty > 0 && up > 0) {
            next.amount = Math.round(qty * up);
          }
        }
        return next;
      })
    );
  };

  const removeDraft = (draftId: string) => {
    setDrafts((prev) => prev.filter((d) => d.draftId !== draftId));
  };

  const selectedDrafts = drafts.filter((d) => d.selected && d.amount > 0 && d.title.trim());

  const handleSaveSelected = async () => {
    if (selectedDrafts.length === 0) {
      setError('Pilih minimal 1 transaksi valid untuk disimpan.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSaveBatch(
        selectedDrafts.map((d) => ({
          kind: d.kind,
          category: d.category,
          title: d.title.trim(),
          date: d.date,
          quantity: d.quantity,
          unit: d.unit,
          unitPrice: d.unitPrice,
          amount: d.amount,
          notes: d.notes,
        }))
      );
      handleClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan transaksi ke buku kas.');
    } finally {
      setSaving(false);
    }
  };

  const quickExamples =
    project.type === 'pertanian'
      ? [
          'Beli 2 sak NPK 16-16-16 harga 175rb/sak dan 1 botol fungisida 85rb di Toko Tani Makmur',
          'Bayar 3 pekerja harian semprot & pasang mulsa masing-masing 100rb',
          `Jual hasil petikan ke-1 sebanyak 65 ${project.yieldUnit} harga 27000 per ${project.yieldUnit}`,
        ]
      : [
          'Beli bahan baku 15 paket harga 45rb/paket dan biaya ongkir 60rb',
          'Penjualan hari ini 32 unit harga 25000 per unit pembayaran transfer',
        ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="smart-receipt-title"
    >
      <div className="bg-white border border-[#E2E8DF] rounded-xl w-full max-w-4xl my-auto overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8DF]">
          <div>
            <h2 id="smart-receipt-title" className="font-display text-base font-bold text-[#18221B]">
              Pindai Nota &amp; Ketik Cepat (AI)
            </h2>
            <p className="text-xs text-[#526357] mt-0.5">
              Unggah foto struk toko tani atau ketik catatan bebas—AI otomatis memecah item, kategori, dan nominalnya.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-2 text-[#526357] hover:text-[#18221B] rounded-lg hover:bg-[#F1F5F0] transition-colors"
            aria-label="Tutup modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Input Zone: Photo Upload + Quick Natural Text */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Photo Upload Box */}
            <div className="lg:col-span-5 space-y-2">
              <label className="block text-xs font-semibold text-[#18221B]">
                Foto Nota / Struk Belanja (Opsional)
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                onChange={handleFileChange}
                className="hidden"
              />
              {imagePreview ? (
                <div className="relative rounded-lg border border-[#D4DDD3] overflow-hidden bg-[#F8FAF7] h-44">
                  <img
                    src={imagePreview}
                    alt="Pratinjau foto nota"
                    className="w-full h-full object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setImageBase64('');
                      setImageMimeType('');
                      setImagePreview('');
                    }}
                    className="absolute top-2 right-2 p-1.5 bg-white/90 hover:bg-white text-[#B91C1C] border border-[#E2E8DF] rounded-md text-xs"
                    aria-label="Hapus foto nota"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full h-44 border border-dashed border-[#BFCBC0] hover:border-[#1B5E3A] bg-[#F8FAF7] hover:bg-[#F1F6F2] rounded-lg flex flex-col items-center justify-center gap-2 px-4 text-center transition-colors"
                >
                  <div className="flex items-center gap-2 text-[#1B5E3A]">
                    <Camera className="w-5 h-5" />
                    <Upload className="w-4 h-4" />
                  </div>
                  <p className="text-xs font-semibold text-[#18221B]">
                    Ambil Foto atau Pilih Gambar Nota
                  </p>
                  <p className="text-[11px] text-[#526357]">
                    Mendukung JPEG, PNG, WebP (otomatis dikompres)
                  </p>
                </button>
              )}
            </div>

            {/* Natural Text Input */}
            <div className="lg:col-span-7 flex flex-col justify-between space-y-2.5">
              <div className="space-y-2 flex-1">
                <label className="block text-xs font-semibold text-[#18221B]">
                  Catatan Cepat Belanja / Panen (Opsional)
                </label>
                <textarea
                  rows={4}
                  maxLength={2000}
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="Contoh: Beli 3 sak pupuk NPK @175rb, beli benih 4 sachet 30rb, dan bayar upah 2 buruh harian 100rb/orang..."
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A] resize-none"
                />
                <div className="space-y-1">
                  <p className="text-[11px] text-[#526357]">Contoh cepat (klik untuk isi):</p>
                  <div className="flex flex-col gap-1">
                    {quickExamples.map((ex, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setTextInput(ex)}
                        className="text-left text-[11px] text-[#1B5E3A] hover:underline truncate"
                      >
                        &ldquo;{ex}&rdquo;
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={analyzing || (!textInput.trim() && !imageBase64)}
                  onClick={handleAnalyze}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1B5E3A] hover:bg-[#14472C] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                >
                  {analyzing ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Membaca Nota &amp; Memilah Item...
                    </>
                  ) : (
                    'Ekstrak Transaksi dengan AI'
                  )}
                </button>
              </div>
            </div>
          </div>

          {error && (
            <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3.5 py-2.5">
              {error}
            </p>
          )}

          {/* Review Extracted Transactions Table */}
          {drafts.length > 0 && (
            <div className="border border-[#E2E8DF] rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-[#F8FAF7] border-b border-[#E2E8DF] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[#18221B]">
                    Hasil Ekstraksi ({drafts.length} item) — Periksa sebelum disimpan
                  </p>
                  {summaryNote && (
                    <p className="text-[11px] text-[#526357] mt-0.5">{summaryNote}</p>
                  )}
                </div>
                <p className="text-xs font-mono-num font-semibold text-[#18221B]">
                  Dipilih: {selectedDrafts.length} item · Total{' '}
                  {formatIDR(selectedDrafts.reduce((s, d) => s + d.amount, 0))}
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8DF] bg-white text-[11px] font-semibold text-[#526357]">
                      <th className="py-2 px-3 w-8"></th>
                      <th className="py-2 px-2">Jenis &amp; Kategori</th>
                      <th className="py-2 px-2">Keterangan</th>
                      <th className="py-2 px-2">Tanggal</th>
                      <th className="py-2 px-2 text-right">Volume</th>
                      <th className="py-2 px-2 text-right">Total (Rp)</th>
                      <th className="py-2 px-2 w-8"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFF4EE]">
                    {drafts.map((d) => (
                      <tr key={d.draftId} className={d.selected ? 'bg-white' : 'bg-[#F8FAF7] opacity-60'}>
                        <td className="py-2 px-3 align-middle">
                          <input
                            type="checkbox"
                            checked={d.selected}
                            onChange={(e) => updateDraft(d.draftId, 'selected', e.target.checked)}
                            className="accent-[#1B5E3A]"
                            aria-label="Pilih transaksi"
                          />
                        </td>
                        <td className="py-2 px-2 space-y-1 min-w-[155px]">
                          <select
                            value={d.kind}
                            onChange={(e) =>
                              updateDraft(d.draftId, 'kind', e.target.value as TransactionKind)
                            }
                            className="w-full px-2 py-1 text-[11px] font-medium bg-white border border-[#D4DDD3] rounded"
                          >
                            <option value="pengeluaran">Modal Keluar</option>
                            <option value="pemasukan">Pemasukan / Panen</option>
                          </select>
                          <select
                            value={d.category}
                            onChange={(e) =>
                              updateDraft(
                                d.draftId,
                                'category',
                                e.target.value as TransactionCategory
                              )
                            }
                            className="w-full px-2 py-1 text-[11px] bg-white border border-[#D4DDD3] rounded"
                          >
                            {CATEGORIES.filter((c) =>
                              d.kind === 'pengeluaran' ? c.forExpense : c.forIncome
                            ).map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 px-2 min-w-[200px] space-y-1">
                          <input
                            type="text"
                            value={d.title}
                            maxLength={140}
                            onChange={(e) => updateDraft(d.draftId, 'title', e.target.value)}
                            className="w-full px-2 py-1 text-xs font-medium bg-white border border-[#D4DDD3] rounded"
                          />
                          <input
                            type="text"
                            value={d.notes}
                            maxLength={500}
                            placeholder="Catatan..."
                            onChange={(e) => updateDraft(d.draftId, 'notes', e.target.value)}
                            className="w-full px-2 py-1 text-[11px] text-[#526357] bg-white border border-[#E2E8DF] rounded"
                          />
                        </td>
                        <td className="py-2 px-2 align-top">
                          <input
                            type="date"
                            value={d.date}
                            onChange={(e) => updateDraft(d.draftId, 'date', e.target.value)}
                            className="px-2 py-1 text-[11px] font-mono-num bg-white border border-[#D4DDD3] rounded"
                          />
                        </td>
                        <td className="py-2 px-2 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={d.quantity}
                              onChange={(e) =>
                                updateDraft(
                                  d.draftId,
                                  'quantity',
                                  Math.max(0, parseFloat(e.target.value) || 0)
                                )
                              }
                              className="w-14 px-1.5 py-1 text-right font-mono-num bg-white border border-[#D4DDD3] rounded"
                            />
                            <input
                              type="text"
                              value={d.unit}
                              onChange={(e) => updateDraft(d.draftId, 'unit', e.target.value)}
                              className="w-14 px-1.5 py-1 text-center bg-[#F8FAF7] border border-[#D4DDD3] rounded"
                            />
                          </div>
                        </td>
                        <td className="py-2 px-2 align-top text-right">
                          <input
                            type="number"
                            min="1"
                            value={d.amount}
                            onChange={(e) =>
                              updateDraft(
                                d.draftId,
                                'amount',
                                Math.max(0, Math.round(parseFloat(e.target.value) || 0))
                              )
                            }
                            className="w-28 px-2 py-1 text-right font-mono-num font-semibold bg-white border border-[#D4DDD3] rounded"
                          />
                        </td>
                        <td className="py-2 px-2 align-top text-right">
                          <button
                            type="button"
                            onClick={() => removeDraft(d.draftId)}
                            className="p-1 text-[#526357] hover:text-[#B91C1C]"
                            aria-label="Hapus baris"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#E2E8DF]">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 text-sm font-medium text-[#526357] hover:text-[#18221B] hover:bg-[#F1F5F0] rounded-lg transition-colors whitespace-nowrap"
            >
              Tutup
            </button>
            {drafts.length > 0 && (
              <button
                type="button"
                disabled={saving || selectedDrafts.length === 0}
                onClick={handleSaveSelected}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold text-white bg-[#1B5E3A] hover:bg-[#14472C] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Menyimpan...
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    Simpan {selectedDrafts.length} Transaksi ke Buku Kas
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

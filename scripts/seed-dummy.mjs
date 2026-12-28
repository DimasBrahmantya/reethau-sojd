import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex === -1) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvLocal();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceRoleKey) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local"
  );
  process.exit(1);
}

const supabase = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const DUMMY_DEPARTMENTS = [
  {
    name: "Direksi",
    description: "Jajaran Direksi PT Reethau Cipta Energi",
  },
  {
    name: "Operasional & Teknik",
    description:
      "Pengelolaan proyek energi bersih, operasional lapangan, serta pemeliharaan sistem pembangkit",
  },
  {
    name: "Keuangan & Administrasi",
    description:
      "Pengelolaan anggaran, pelaporan keuangan, akuntansi, perpajakan, dan pengadaan perusahaan",
  },
  {
    name: "SDM & Legal",
    description:
      "Pengembangan sumber daya manusia, kepatuhan regulasi energi, dan tata kelola kontrak perusahaan",
  },
];

const DUMMY_POSITIONS = [
  {
    name: "Direktur Utama",
    department: "Direksi",
    parent: null,
    level: 1,
    sort_order: 10,
    holders: ["Hendra Wijaya"],
  },
  {
    name: "Manajer Operasional",
    department: "Operasional & Teknik",
    parent: "Direktur Utama",
    level: 2,
    sort_order: 10,
    holders: ["Budi Santoso"],
  },
  {
    name: "Manajer Keuangan",
    department: "Keuangan & Administrasi",
    parent: "Direktur Utama",
    level: 2,
    sort_order: 20,
    holders: ["Siti Rahmawati"],
  },
  {
    name: "Manajer SDM & Legal",
    department: "SDM & Legal",
    parent: "Direktur Utama",
    level: 2,
    sort_order: 30,
    holders: [],
  },
  {
    name: "Kepala Proyek Energi Surya",
    department: "Operasional & Teknik",
    parent: "Manajer Operasional",
    level: 3,
    sort_order: 10,
    holders: ["Andi Pratama"],
  },
  {
    name: "Supervisor Pemeliharaan & K3",
    department: "Operasional & Teknik",
    parent: "Manajer Operasional",
    level: 3,
    sort_order: 20,
    holders: ["Rizky Kurniawan", "Dedi Saputra"],
  },
  {
    name: "Engineer Perencanaan Sistem",
    department: "Operasional & Teknik",
    parent: "Manajer Operasional",
    level: 3,
    sort_order: 30,
    holders: [],
  },
  {
    name: "Staf Akuntansi & Pajak",
    department: "Keuangan & Administrasi",
    parent: "Manajer Keuangan",
    level: 3,
    sort_order: 10,
    holders: ["Dewi Lestari"],
  },
  {
    name: "Staf Pengadaan & Logistik",
    department: "Keuangan & Administrasi",
    parent: "Manajer Keuangan",
    level: 3,
    sort_order: 20,
    holders: ["Fajar Nugroho"],
  },
  {
    name: "Spesialis HR & Kepatuhan",
    department: "SDM & Legal",
    parent: "Manajer SDM & Legal",
    level: 3,
    sort_order: 10,
    holders: ["Nadia Putri"],
  },
];

const DUMMY_JDS = [
  {
    position: "Direktur Utama",
    version_number: 1,
    status: "active",
    document_code: "JD-DIR-001",
    effective_date: "2026-01-01",
    job_purpose:
      "Memimpin arah strategis, tata kelola korporasi, serta pencapaian target bisnis dan keberlanjutan PT Reethau Cipta Energi di sektor energi bersih.",
    responsibilities: [
      "Menetapkan rencana strategis jangka pendek dan jangka panjang perusahaan.",
      "Mengawasi kinerja seluruh divisi operasional, keuangan, dan SDM & Legal.",
      "Membangun kemitraan strategis dengan investor, pemerintah, dan mitra proyek energi.",
      "Memastikan penerapan tata kelola perusahaan yang baik (GCG) dan kepatuhan regulasi.",
    ],
    authorities: [
      "Menyetujui rencana kerja dan anggaran tahunan perusahaan (RKAP).",
      "Menandatangani perjanjian kerja sama strategis dan kontrak proyek bernilai tinggi.",
      "Menyetujui struktur organisasi, pengangkatan manajer, dan kebijakan perusahaan.",
    ],
    qualifications: [
      "Pendidikan minimal S1/S2 Teknik, Manajemen, atau Ekonomi.",
      "Pengalaman minimal 10 tahun pada posisi kepemimpinan di sektor energi atau infrastruktur.",
      "Memiliki kemampuan kepemimpinan strategis, negosiasi, dan manajemen risiko bisnis.",
    ],
    work_relationships: {
      internal: [
        "Dewan Komisaris",
        "Manajer Operasional",
        "Manajer Keuangan",
        "Manajer SDM & Legal",
      ],
      external: [
        "Kementerian ESDM & Regulator",
        "Investor & Perbankan",
        "Mitra Strategis & Klien Korporasi",
      ],
    },
    performance_indicators: [
      "Pencapaian target pendapatan dan EBITDA tahunan ≥ 100%",
      "Pertumbuhan kapasitas proyek energi terbarukan terpasang sesuai target",
      "Kepatuhan 100% terhadap regulasi keselamatan dan tata kelola perusahaan",
    ],
  },
  {
    position: "Manajer Operasional",
    version_number: 1,
    status: "archived",
    document_code: "JD-OPS-001",
    effective_date: "2025-01-01",
    job_purpose:
      "Mengelola pelaksanaan proyek dan operasional harian divisi teknik agar berjalan tepat waktu dan sesuai standar mutu perusahaan.",
    responsibilities: [
      "Menyusun jadwal pelaksanaan proyek dan alokasi tim lapangan.",
      "Memantau progres harian instalasi dan pemeliharaan sistem pembangkit.",
      "Melaporkan pencapaian operasional bulanan kepada Direktur Utama.",
    ],
    authorities: [
      "Menyetujui penugasan tim lapangan dan lembur operasional.",
      "Mengusulkan kebutuhan peralatan teknis kepada bagian pengadaan.",
    ],
    qualifications: [
      "Pendidikan minimal S1 Teknik Elektro, Teknik Mesin, atau Teknik Industri.",
      "Pengalaman minimal 5 tahun di bidang operasional proyek energi.",
    ],
    work_relationships: {
      internal: ["Direktur Utama", "Tim Proyek & Pemeliharaan"],
      external: ["Subkontraktor Lapangan", "Vendor Peralatan"],
    },
    performance_indicators: [
      "Ketepatan waktu penyelesaian proyek ≥ 90%",
      "Zero fatality pada seluruh lokasi proyek",
    ],
  },
  {
    position: "Manajer Operasional",
    version_number: 2,
    status: "active",
    document_code: "JD-OPS-001",
    effective_date: "2026-01-01",
    job_purpose:
      "Merencanakan, mengoordinasikan, dan mengendalikan seluruh kegiatan operasional proyek energi bersih, pemeliharaan aset pembangkit, serta penerapan standar K3 secara optimal.",
    responsibilities: [
      "Menyusun rencana kerja operasional, jadwal proyek, dan alokasi sumber daya teknik.",
      "Mengawasi pelaksanaan proyek energi surya dari tahap engineering hingga commissioning.",
      "Memastikan standar Keselamatan dan Kesehatan Kerja (K3) diterapkan secara ketat di seluruh lokasi proyek.",
      "Mengevaluasi kinerja subkontraktor dan efisiensi biaya operasional proyek.",
      "Menyampaikan laporan kinerja operasional dan mitigasi risiko kepada Direktur Utama.",
    ],
    authorities: [
      "Menyetujui jadwal kerja, izin kerja berisiko tinggi (PTW), dan penerimaan hasil kerja subkontraktor.",
      "Menghentikan sementara aktivitas lapangan apabila ditemukan pelanggaran standar K3.",
      "Menilai kinerja tahunan seluruh personel di bawah Divisi Operasional & Teknik.",
    ],
    qualifications: [
      "Pendidikan minimal S1 Teknik Elektro / Teknik Energi / Teknik Industri.",
      "Pengalaman minimal 7 tahun di manajemen proyek EPC atau energi terbarukan.",
      "Memiliki sertifikasi manajemen proyek (PMP/setara) atau sertifikasi K3 Umum.",
    ],
    work_relationships: {
      internal: [
        "Direktur Utama",
        "Kepala Proyek Energi Surya",
        "Supervisor Pemeliharaan & K3",
        "Engineer Perencanaan Sistem",
        "Manajer Keuangan",
      ],
      external: [
        "Klien Proyek & Konsultan Pengawas",
        "Subkontraktor EPC",
        "PLN & Instansi Teknis Terkait",
      ],
    },
    performance_indicators: [
      "Tingkat penyelesaian proyek tepat waktu dan sesuai anggaran ≥ 95%",
      "Ketersediaan (availability) sistem pembangkit yang dikelola ≥ 98,5%",
      "Zero Lost Time Injury (LTI) sepanjang tahun berjalan",
    ],
  },
  {
    position: "Manajer Operasional",
    version_number: 3,
    status: "draft",
    document_code: "JD-OPS-001",
    effective_date: "2026-07-01",
    job_purpose:
      "Memimpin transformasi digital operasional, pengendalian proyek energi bersih skala utilitas, serta penerapan sistem manajemen K3 & lingkungan (HSE) berstandar ISO.",
    responsibilities: [
      "Menyusun roadmap operasional proyek energi surya dan sistem penyimpanan energi (BESS).",
      "Mengimplementasikan sistem pemantauan kinerja pembangkit berbasis SCADA/IoT.",
      "Memastikan kepatuhan terhadap standar ISO 45001 dan ISO 14001 di seluruh site.",
      "Mengoptimalkan produktivitas tim engineering, proyek, dan O&M.",
    ],
    authorities: [
      "Menyetujui perubahan teknis proyek (engineering change order) dalam batas anggaran.",
      "Menghentikan aktivitas operasional yang melanggar standar K3 dan lingkungan.",
      "Merekomendasikan pemilihan mitra EPC strategis kepada Direktur Utama.",
    ],
    qualifications: [
      "Pendidikan minimal S1/S2 Teknik Elektro, Teknik Energi, atau Teknik Industri.",
      "Pengalaman minimal 8 tahun di bidang EPC energi terbarukan dan O&M.",
      "Memahami sistem SCADA, BESS, serta standar ISO 45001/14001.",
    ],
    work_relationships: {
      internal: [
        "Direktur Utama",
        "Seluruh Kepala Proyek & Supervisor O&M",
        "Manajer Keuangan",
        "Manajer SDM & Legal",
      ],
      external: [
        "Klien Korporasi & Industri",
        "Mitra EPC & OEM Peralatan",
        "Lembaga Sertifikasi ISO & Regulator K3",
      ],
    },
    performance_indicators: [
      "On-time & on-budget delivery proyek ≥ 97%",
      "Plant availability ≥ 99%",
      "Zero LTI & lulus audit sertifikasi HSE",
    ],
  },
  {
    position: "Manajer Keuangan",
    version_number: 1,
    status: "active",
    document_code: "JD-FIN-001",
    effective_date: "2026-01-01",
    job_purpose:
      "Mengelola kesehatan keuangan perusahaan, perencanaan anggaran, pelaporan akuntansi dan perpajakan, serta pengendalian kas dan pengadaan secara akurat dan transparan.",
    responsibilities: [
      "Menyusun anggaran tahunan perusahaan dan proyeksi arus kas (cash flow).",
      "Memastikan laporan keuangan bulanan dan tahunan disusun sesuai PSAK.",
      "Mengawasi kepatuhan pelaporan dan pembayaran pajak perusahaan.",
      "Mengendalikan proses pengadaan barang dan jasa agar efisien dan akuntabel.",
    ],
    authorities: [
      "Memverifikasi dan menyetujui pencairan dana operasional sesuai batas otorisasi.",
      "Menyetujui pemilihan vendor pengadaan rutin.",
      "Mengevaluasi kinerja staf akuntansi, pajak, dan pengadaan.",
    ],
    qualifications: [
      "Pendidikan minimal S1 Akuntansi atau Manajemen Keuangan.",
      "Pengalaman minimal 6 tahun di bidang keuangan korporasi atau proyek.",
      "Memiliki sertifikasi Brevet A & B dan menguasai standar PSAK.",
    ],
    work_relationships: {
      internal: [
        "Direktur Utama",
        "Staf Akuntansi & Pajak",
        "Staf Pengadaan & Logistik",
        "Manajer Operasional",
      ],
      external: [
        "Kantor Akuntan Publik (Auditor Eksternal)",
        "Bank & Lembaga Pembiayaan",
        "Konsultan Pajak & Direktorat Jenderal Pajak",
      ],
    },
    performance_indicators: [
      "Ketepatan waktu penyampaian laporan keuangan bulanan (maks. H+7)",
      "Akurasi kepatuhan pajak 100% tanpa denda keterlambatan",
      "Realisasi efisiensi biaya pengadaan ≥ 5% dari pagu anggaran",
    ],
  },
  {
    position: "Manajer SDM & Legal",
    version_number: 1,
    status: "draft",
    document_code: "JD-HRL-001",
    effective_date: "2026-02-01",
    job_purpose:
      "Mengelola strategi pengembangan talenta, hubungan industrial, kepatuhan hukum korporasi, serta peninjauan kontrak bisnis PT Reethau Cipta Energi.",
    responsibilities: [
      "Menyusun kebijakan SDM, sistem rekrutmen, pelatihan, dan penilaian kinerja.",
      "Meninjau dan menyusun perjanjian kerja sama, kontrak EPC, serta dokumen legal perusahaan.",
      "Memastikan kepatuhan perusahaan terhadap peraturan ketenagakerjaan dan perizinan energi.",
    ],
    authorities: [
      "Memberikan rekomendasi hukum sebelum penandatanganan kontrak oleh Direksi.",
      "Menyetujui proses rekrutmen dan program pelatihan karyawan.",
    ],
    qualifications: [
      "Pendidikan minimal S1 Hukum atau Psikologi/Manajemen SDM.",
      "Pengalaman minimal 6 tahun di bidang HR & Corporate Legal.",
      "Memahami UU Ketenagakerjaan dan hukum kontrak komersial.",
    ],
    work_relationships: {
      internal: [
        "Direktur Utama",
        "Spesialis HR & Kepatuhan",
        "Seluruh Manajer Divisi",
      ],
      external: ["Notaris & Konsultan Hukum", "Disnaker & Instansi Perizinan"],
    },
    performance_indicators: [
      "Pemenuhan kebutuhan posisi strategis tepat waktu ≥ 90%",
      "Zero temuan pelanggaran kepatuhan hukum & ketenagakerjaan",
    ],
  },
  {
    position: "Kepala Proyek Energi Surya",
    version_number: 1,
    status: "active",
    document_code: "JD-OPS-002",
    effective_date: "2026-01-01",
    job_purpose:
      "Memimpin eksekusi proyek instalasi PLTS atap dan skala industri mulai dari perencanaan lapangan, koordinasi tim, hingga serah terima (BAST) ke klien.",
    responsibilities: [
      "Menyusun rencana pelaksanaan proyek (WBS, kurva-S, dan kebutuhan material).",
      "Mengoordinasikan tim instalasi, engineer, dan subkontraktor di lokasi proyek.",
      "Mengendalikan mutu pekerjaan, progres jadwal, dan biaya proyek di lapangan.",
      "Menyusun laporan progres mingguan dan berita acara serah terima proyek.",
    ],
    authorities: [
      "Mengatur penugasan harian tim proyek di lapangan.",
      "Melakukan inspeksi mutu dan menyetujui progres pekerjaan subkontraktor.",
    ],
    qualifications: [
      "Pendidikan minimal S1 Teknik Elektro atau Teknik Sipil.",
      "Pengalaman minimal 4 tahun memimpin proyek instalasi PLTS atau kelistrikan.",
      "Menguasai manajemen jadwal proyek (MS Project/Primavera) dan gambar teknik.",
    ],
    work_relationships: {
      internal: [
        "Manajer Operasional",
        "Supervisor Pemeliharaan & K3",
        "Engineer Perencanaan Sistem",
        "Staf Pengadaan & Logistik",
      ],
      external: ["Perwakilan Klien di Site", "Subkontraktor Instalasi"],
    },
    performance_indicators: [
      "Penyelesaian proyek sesuai jadwal dan spesifikasi teknis ≥ 95%",
      "Deviasi biaya proyek ≤ 3% dari RAB",
    ],
  },
  {
    position: "Supervisor Pemeliharaan & K3",
    version_number: 1,
    status: "active",
    document_code: "JD-OPS-003",
    effective_date: "2026-01-01",
    job_purpose:
      "Menjalankan program pemeliharaan preventif dan korektif pembangkit serta mengawasi penerapan prosedur keselamatan kerja (K3) di seluruh lokasi operasional.",
    responsibilities: [
      "Melaksanakan inspeksi rutin dan pemeliharaan berkala modul surya, inverter, dan panel distribusi.",
      "Menangani gangguan teknis secara cepat untuk menjaga performa pembangkit.",
      "Melakukan safety briefing, inspeksi APD, dan pencatatan izin kerja aman (PTW).",
      "Menyusun laporan kinerja pemeliharaan dan insiden/near-miss K3.",
    ],
    authorities: [
      "Menegur dan menghentikan pekerjaan tidak aman di lapangan.",
      "Menentukan prioritas perbaikan peralatan operasional.",
    ],
    qualifications: [
      "Pendidikan minimal D3/S1 Teknik Elektro atau K3.",
      "Pengalaman minimal 3 tahun di bidang O&M kelistrikan dan pengawasan K3.",
      "Memiliki sertifikat Ahli K3 Umum atau K3 Listrik.",
    ],
    work_relationships: {
      internal: ["Manajer Operasional", "Kepala Proyek Energi Surya"],
      external: ["Tim Teknis Klien", "Vendor Layanan Purna Jual"],
    },
    performance_indicators: [
      "Response time penanganan gangguan kritis ≤ 4 jam",
      "Kepatuhan checklist pemeliharaan preventif 100%",
      "Zero kecelakaan kerja di area tanggung jawab",
    ],
  },
  {
    position: "Staf Akuntansi & Pajak",
    version_number: 1,
    status: "active",
    document_code: "JD-FIN-002",
    effective_date: "2026-01-01",
    job_purpose:
      "Melaksanakan pencatatan transaksi keuangan harian, rekonsiliasi bank, penyusunan laporan akuntansi, serta perhitungan dan pelaporan pajak secara tepat waktu.",
    responsibilities: [
      "Mencatat jurnal transaksi operasional, proyek, piutang, dan utang usaha.",
      "Melakukan rekonsiliasi kas dan bank secara berkala.",
      "Menghitung, menyetor, dan melaporkan SPT Masa (PPN, PPh 21, 23, 4(2)) serta SPT Tahunan.",
      "Menyiapkan dokumen pendukung untuk keperluan audit internal maupun eksternal.",
    ],
    authorities: [
      "Memverifikasi kelengkapan bukti transaksi sebelum proses pembukuan.",
      "Meminta klarifikasi dokumen pendukung transaksi kepada divisi terkait.",
    ],
    qualifications: [
      "Pendidikan minimal D3/S1 Akuntansi atau Perpajakan.",
      "Pengalaman minimal 2 tahun di bidang akuntansi dan perpajakan.",
      "Menguasai software akuntansi dan aplikasi e-Faktur / Coretax.",
    ],
    work_relationships: {
      internal: ["Manajer Keuangan", "Staf Pengadaan & Logistik"],
      external: ["Konsultan Pajak", "Auditor Eksternal"],
    },
    performance_indicators: [
      "Ketepatan waktu pelaporan SPT Masa 100%",
      "Zero selisih rekonsiliasi bank bulanan",
    ],
  },
  {
    position: "Staf Pengadaan & Logistik",
    version_number: 1,
    status: "active",
    document_code: "JD-FIN-003",
    effective_date: "2026-01-01",
    job_purpose:
      "Mengelola proses pembelian material proyek dan kebutuhan kantor, evaluasi pemasok, serta distribusi logistik ke lokasi proyek secara tepat waktu dan efisien.",
    responsibilities: [
      "Menerima permintaan pembelian (PR), mencari penawaran harga, dan menerbitkan Purchase Order (PO).",
      "Memastikan pengiriman material proyek tiba tepat waktu dan sesuai spesifikasi.",
      "Mengelola pencatatan stok gudang dan dokumentasi penerimaan barang.",
      "Memelihara database vendor dan melakukan evaluasi kinerja pemasok secara berkala.",
    ],
    authorities: [
      "Melakukan negosiasi harga dan termin pembayaran awal dengan pemasok.",
      "Menolak barang yang tidak sesuai spesifikasi PO saat serah terima.",
    ],
    qualifications: [
      "Pendidikan minimal D3/S1 Manajemen, Teknik Industri, atau Logistik.",
      "Pengalaman minimal 2 tahun di bidang procurement atau supply chain.",
      "Teliti, jujur, dan memiliki kemampuan negosiasi yang baik.",
    ],
    work_relationships: {
      internal: [
        "Manajer Keuangan",
        "Kepala Proyek Energi Surya",
        "Staf Akuntansi & Pajak",
      ],
      external: ["Pemasok Material & Peralatan", "Perusahaan Ekspedisi"],
    },
    performance_indicators: [
      "Ketepatan waktu pengiriman material ke site ≥ 95%",
      "Kepatuhan kelengkapan dokumen PR/PO/BAPB 100%",
    ],
  },
  {
    position: "Spesialis HR & Kepatuhan",
    version_number: 1,
    status: "active",
    document_code: "JD-HRL-002",
    effective_date: "2026-01-01",
    job_purpose:
      "Menjalankan administrasi SDM, proses rekrutmen, pengelolaan data karyawan, serta pemantauan kelengkapan perizinan dan dokumen kepatuhan perusahaan.",
    responsibilities: [
      "Mengelola proses rekrutmen, onboarding karyawan baru, dan pembaruan data personel.",
      "Mengadministrasikan absensi, cuti, BPJS, dan persiapan data penggajian.",
      "Memantau masa berlaku perizinan usaha, sertifikasi K3, dan dokumen legal perusahaan.",
      "Mendukung penyusunan serta distribusi dokumen Struktur Organisasi dan Job Description.",
    ],
    authorities: [
      "Melakukan skrining awal kandidat dan menjadwalkan wawancara kerja.",
      "Meminta kelengkapan dokumen administrasi kepegawaian dari karyawan.",
    ],
    qualifications: [
      "Pendidikan minimal S1 Psikologi, Hukum, atau Manajemen SDM.",
      "Pengalaman minimal 2 tahun di bidang HR Generalist atau Compliance.",
      "Memahami administrasi BPJS, peraturan ketenagakerjaan, dan tata kelola dokumen.",
    ],
    work_relationships: {
      internal: ["Manajer SDM & Legal", "Seluruh Karyawan & Kepala Divisi"],
      external: ["BPJS Kesehatan & Ketenagakerjaan", "Portal Rekrutmen"],
    },
    performance_indicators: [
      "Akurasi data kepegawaian dan absensi 100%",
      "Pembaruan dokumen perizinan & sertifikasi selesai sebelum jatuh tempo",
    ],
  },
];

async function seed() {
  console.log("Memulai pengisian data dummy PT Reethau Cipta Energi...");

  // Find an admin profile for audit fields if available
  const { data: adminProfiles } = await supabase
    .from("profiles")
    .select("id")
    .eq("role", "admin")
    .limit(1);
  const actorId = adminProfiles?.[0]?.id ?? null;

  // 1. Departments (idempotent by case-insensitive name)
  const { data: existingDepts, error: deptFetchErr } = await supabase
    .from("departments")
    .select("id, name");
  if (deptFetchErr) throw deptFetchErr;

  const deptIdByName = new Map(
    (existingDepts ?? []).map((d) => [d.name.trim().toLowerCase(), d.id])
  );

  let createdDepts = 0;
  for (const dept of DUMMY_DEPARTMENTS) {
    const key = dept.name.trim().toLowerCase();
    if (!deptIdByName.has(key)) {
      const { data, error } = await supabase
        .from("departments")
        .insert({
          name: dept.name,
          description: dept.description,
          created_by: actorId,
          updated_by: actorId,
        })
        .select("id, name")
        .single();
      if (error) throw error;
      deptIdByName.set(key, data.id);
      createdDepts++;
    }
  }
  console.log(
    `Divisi: ${createdDepts} baru ditambahkan (total ${deptIdByName.size}).`
  );

  // 2. Positions (insert top-down so parent_position_id is always resolved)
  const { data: existingPos, error: posFetchErr } = await supabase
    .from("positions")
    .select("id, name, department_id");
  if (posFetchErr) throw posFetchErr;

  const posIdByName = new Map(
    (existingPos ?? []).map((p) => [p.name.trim().toLowerCase(), p.id])
  );

  let createdPos = 0;
  for (const pos of DUMMY_POSITIONS) {
    const key = pos.name.trim().toLowerCase();
    if (!posIdByName.has(key)) {
      const departmentId = deptIdByName.get(pos.department.toLowerCase());
      if (!departmentId) {
        throw new Error(`Department tidak ditemukan: ${pos.department}`);
      }
      const parentId = pos.parent
        ? (posIdByName.get(pos.parent.toLowerCase()) ?? null)
        : null;

      const { data, error } = await supabase
        .from("positions")
        .insert({
          name: pos.name,
          department_id: departmentId,
          parent_position_id: parentId,
          level: pos.level,
          sort_order: pos.sort_order,
          created_by: actorId,
          updated_by: actorId,
        })
        .select("id, name")
        .single();
      if (error) throw error;
      posIdByName.set(key, data.id);
      createdPos++;
    }
  }
  console.log(
    `Jabatan: ${createdPos} baru ditambahkan (total ${posIdByName.size}).`
  );

  // 3. Employees (idempotent by position_id + full_name)
  const { data: existingEmps, error: empFetchErr } = await supabase
    .from("employees")
    .select("id, position_id, full_name");
  if (empFetchErr) throw empFetchErr;

  const existingEmpKeys = new Set(
    (existingEmps ?? []).map(
      (e) => `${e.position_id}::${e.full_name.trim().toLowerCase()}`
    )
  );

  let createdEmps = 0;
  for (const pos of DUMMY_POSITIONS) {
    const posId = posIdByName.get(pos.name.trim().toLowerCase());
    if (!posId) continue;
    for (const holder of pos.holders) {
      const empKey = `${posId}::${holder.trim().toLowerCase()}`;
      if (!existingEmpKeys.has(empKey)) {
        const { error } = await supabase.from("employees").insert({
          position_id: posId,
          full_name: holder,
          created_by: actorId,
          updated_by: actorId,
        });
        if (error) throw error;
        existingEmpKeys.add(empKey);
        createdEmps++;
      }
    }
  }
  console.log(
    `Pemegang Jabatan: ${createdEmps} baru ditambahkan (total ${existingEmpKeys.size}).`
  );

  // 4. Job Descriptions (idempotent by position_id + version_number)
  const { data: existingJds, error: jdFetchErr } = await supabase
    .from("job_descriptions")
    .select("id, position_id, version_number");
  if (jdFetchErr) throw jdFetchErr;

  const existingJdKeys = new Set(
    (existingJds ?? []).map((j) => `${j.position_id}::${j.version_number}`)
  );

  let createdJds = 0;
  for (const jd of DUMMY_JDS) {
    const posId = posIdByName.get(jd.position.trim().toLowerCase());
    if (!posId) continue;
    const jdKey = `${posId}::${jd.version_number}`;
    if (!existingJdKeys.has(jdKey)) {
      const { error } = await supabase.from("job_descriptions").insert({
        position_id: posId,
        version_number: jd.version_number,
        status: jd.status,
        document_code: jd.document_code,
        effective_date: jd.effective_date,
        job_purpose: jd.job_purpose,
        responsibilities: jd.responsibilities,
        authorities: jd.authorities,
        qualifications: jd.qualifications,
        work_relationships: jd.work_relationships,
        performance_indicators: jd.performance_indicators,
        created_by: actorId,
        updated_by: actorId,
      });
      if (error) throw error;
      existingJdKeys.add(jdKey);
      createdJds++;
    }
  }
  console.log(
    `Job Description: ${createdJds} versi baru ditambahkan (total ${existingJdKeys.size}).`
  );

  console.log("Selesai! Data dummy siap digunakan di Dashboard, Master Data, Bagan SO, dan JD.");
}

seed().catch((err) => {
  console.error("Gagal mengisi data dummy:", err);
  process.exit(1);
});

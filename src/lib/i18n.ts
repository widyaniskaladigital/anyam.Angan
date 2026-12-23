export type AppLanguage = "id" | "en";

export const LANGUAGE_STORAGE_KEY = "rangka_lang_v1";
export const WELCOME_SEEN_STORAGE_KEY = "rangka_welcome_seen_v1";

export function normalizeAppLanguage(value: unknown): AppLanguage {
  if (typeof value !== "string") return "id";
  const lower = value.trim().toLowerCase();
  if (lower.startsWith("en")) return "en";
  return "id";
}

export function getTtsLanguageTag(lang: AppLanguage): "id-ID" | "en-US" {
  return lang === "en" ? "en-US" : "id-ID";
}

export function getAiLanguageInstruction(lang: AppLanguage): string {
  if (lang === "en") {
    return "IMPORTANT LANGUAGE RULE: Respond completely in clear, natural, professional English (including summaries, explanations, recommendations, and any JSON summary field). Keep code, SQL/NoSQL identifiers, and file paths idiomatic.";
  }
  return "ATURAN BAHASA PENTING: Jawab sepenuhnya dalam Bahasa Indonesia yang jelas, ringkas, dan profesional (termasuk ringkasan, penjelasan, rekomendasi, dan kolom summary pada JSON). Biarkan kode, nama tabel/kolom SQL/NoSQL, dan path file tetap idiomatik.";
}

export interface StudioMessages {
  metaTitle: string;
  brand: string;
  steps: {
    bpmn: string;
    dbml: string;
    mock: string;
    ui: string;
    project: string;
  };
  stepsShort: {
    bpmn: string;
    dbml: string;
    mock: string;
    ui: string;
    project: string;
  };
  header: {
    dark: string;
    light: string;
    toDarkAria: string;
    toLightAria: string;
    tour: string;
    aiAssistant: string;
    switchLangAria: string;
    switchLangTitle: string;
  };
  workspace: {
    selectProjectAria: string;
    manageProject: string;
    manageProjectAria: string;
    newProject: string;
    newProjectShort: string;
    savedNotice: string;
    aiSettingsApplied: string;
  };
  welcome: {
    badge: string;
    title: string;
    subtitle: string;
    chooseLabel: string;
    idTitle: string;
    idDesc: string;
    enTitle: string;
    enDesc: string;
    aiSyncNote: string;
    ctaId: string;
    ctaEn: string;
    stages: string[];
  };
  projectModals: {
    manageTitle: string;
    manageSubtitle: string;
    nameLabel: string;
    descLabel: string;
    duplicateBtn: string;
    deleteBtn: string;
    cancelBtn: string;
    saveBtn: string;
    newTitle: string;
    newSubtitle: string;
    newNamePlaceholder: string;
    newDescPlaceholder: string;
    createBtn: string;
    deleteConfirmTitle: string;
    deleteConfirmDesc: string;
  };
  aiDrawer: {
    title: string;
    activeContext: string;
    clear: string;
    closeAria: string;
    tabChat: string;
    tabSettings: string;
    modeChat: string;
    modeApply: string;
    configureBtn: string;
    emptyIntro: string;
    quickPrompts: string;
    placeholderPrefix: string;
    enterHint: string;
    send: string;
    sending: string;
    applyBtn: string;
    appliedBtn: string;
    serverConnError: string;
    genericError: string;
    saveSettingsError: string;
    saveSettingsOk: string;
    saveSettingsInvalid: string;
    securityNote: string;
    saveSettingsBtn: string;
    savingSettingsBtn: string;
    available: string;
    notConfigured: string;
    stepLabels: Record<"bpmn" | "dbml" | "mock" | "ui" | "project", string>;
    prompts: Record<"bpmn" | "dbml" | "mock" | "ui" | "project", string[]>;
  };
  tour: {
    tourLabel: string;
    tabFocus: string;
    fullTour: string;
    queryDemo: string;
    aiStory: string;
    ttsProvider: string;
    script: string;
    list: string;
    goal: string;
    explanation: string;
    prevAria: string;
    nextAria: string;
    startPresentation: string;
    pause: string;
    restart: string;
    testVoice: string;
    freeChrome: string;
    closeAria: string;
    speedAria: string;
    pauseAria: string;
    loadingAudioPrefix: string;
    pauseCountdown: string;
    redirectTo: string;
  };
  studio: {
    bpmnListTitle: string;
    bpmnProperties: string;
    bpmnCanvasTab: string;
    bpmnListTab: string;
    bpmnPropsTab: string;
    bpmnTourBtn: string;
    bpmnExpandBtn: string;
    bpmnSyncDbml: string;
    bpmnSyncShort: string;
    bpmnAiImprove: string;
    bpmnElementLabel: string;
    bpmnTypeLabel: string;
    bpmnLaneLabel: string;
    bpmnNotesLabel: string;
    dbmlAddTable: string;
    dbmlAddCollection: string;
    dbmlSyncFromBpmn: string;
    dbmlOptimizeAi: string;
    dbmlNextToMock: string;
    dbmlCodeTab: string;
    dbmlErdTab: string;
    dbmlCollectionTab: string;
    mockTablesTitle: string;
    mockCollectionsTitle: string;
    mockOptionsBtn: string;
    mockCloseOptionsBtn: string;
    mockDataTab: string;
    mockQueryTab: string;
    mockObjectsTab: string;
    mockExportTab: string;
    mockRowsPerTable: string;
    mockLocaleLabel: string;
    mockAiHelp: string;
    uiRoutesTitle: string;
    uiComponentsTab: string;
    uiGrapesTab: string;
    uiMonacoTab: string;
    uiPreviewBtn: string;
    uiNextProject: string;
    uiTokensLabel: string;
    uiAccentLabel: string;
    uiPreviewTab: string;
    uiDocsTab: string;
    projectConfigTab: string;
    projectFilesTab: string;
    projectEditorTab: string;
    projectFilesCount: string;
    projectAuditLabel: string;
    projectSkillsLabel: string;
    projectAiAdvice: string;
    projectCopyTree: string;
    projectCopied: string;
    projectDownloadZip: string;
    projectPreparingZip: string;
    projectActivePlatforms: string;
    projectApplyOptimal: string;
    projectReleaseAudit: string;
    projectEditContent: string;
    projectDoneEdit: string;
    projectNewFile: string;
    projectStructure: string;
  };
}

export const MESSAGES: Record<AppLanguage, StudioMessages> = {
  id: {
    metaTitle: "Rangka — Studio Arsitektur Sistem Bisnis",
    brand: "Rangka",
    steps: {
      bpmn: "1. BPMN",
      dbml: "2. DBML",
      mock: "3. Mock Data",
      ui: "4. Visual App",
      project: "5. Proyek",
    },
    stepsShort: {
      bpmn: "BPMN",
      dbml: "DBML",
      mock: "Mock",
      ui: "Visual",
      project: "Proyek",
    },
    header: {
      dark: "Gelap",
      light: "Terang",
      toDarkAria: "Aktifkan mode gelap",
      toLightAria: "Aktifkan mode terang",
      tour: "Tour",
      aiAssistant: "Asisten AI",
      switchLangAria: "Ganti bahasa ke English",
      switchLangTitle: "Switch language: ID / EN",
    },
    workspace: {
      selectProjectAria: "Pilih proyek aktif",
      manageProject: "Kelola",
      manageProjectAria: "Kelola atau ubah proyek aktif",
      newProject: "Proyek Baru",
      newProjectShort: "Baru",
      savedNotice: "Perubahan tersimpan.",
      aiSettingsApplied: "Pengaturan provider AI Generate & AI TTS diterapkan.",
    },
    welcome: {
      badge: "Studio Arsitektur Sistem End-to-End",
      title: "Selamat Datang di Rangka",
      subtitle:
        "Rancang sistem bisnis lengkap dari alur proses hingga blueprint proyek siap pakai — dalam satu ruang kerja modern.",
      chooseLabel: "Pilih bahasa antarmuka Anda:",
      idTitle: "Bahasa Indonesia",
      idDesc: "Seluruh menu, dokumentasi, Tour, suara TTS, dan Asisten AI dalam Bahasa Indonesia.",
      enTitle: "English",
      enDesc: "Full UI, documentation, interactive Tour, TTS voice, and AI Assistant in English.",
      aiSyncNote:
        "Bahasa Asisten AI dan narasi Tour otomatis mengikuti pilihan Anda. Anda dapat menggantinya kapan saja di bilah atas.",
      ctaId: "Mulai dengan Bahasa Indonesia",
      ctaEn: "Continue in English",
      stages: ["BPMN", "DBML", "Mock Data", "Visual App", "Blueprint"],
    },
    projectModals: {
      manageTitle: "Kelola Proyek",
      manageSubtitle: "Ubah nama, deskripsi, duplikat, atau hapus proyek ini.",
      nameLabel: "Nama Proyek",
      descLabel: "Deskripsi Singkat",
      duplicateBtn: "Duplikat",
      deleteBtn: "Hapus",
      cancelBtn: "Batal",
      saveBtn: "Simpan",
      newTitle: "Buat Proyek Baru",
      newSubtitle: "Mulai ruang kerja baru dari templat BPMN dan skema dasar.",
      newNamePlaceholder: "Contoh: Sistem Klinik Terpadu",
      newDescPlaceholder: "Ringkasan tujuan dan cakupan sistem...",
      createBtn: "Buat Proyek",
      deleteConfirmTitle: "Hapus proyek ini?",
      deleteConfirmDesc: "Tindakan ini tidak dapat dibatalkan.",
    },
    aiDrawer: {
      title: "Asisten AI & Provider",
      activeContext: "Konteks aktif",
      clear: "Bersihkan",
      closeAria: "Tutup Asisten AI",
      tabChat: "Chat & Kanvas",
      tabSettings: "Provider AI & TTS",
      modeChat: "Saran & Diskusi",
      modeApply: "Ubah Kanvas (JSON)",
      configureBtn: "Atur",
      emptyIntro:
        "Tanyakan saran arsitektur atau pilih mode Ubah Kanvas (JSON) untuk langsung memperbarui tahap aktif.",
      quickPrompts: "Contoh prompt cepat",
      placeholderPrefix: "Tulis instruksi untuk",
      enterHint: "Tekan Enter untuk kirim",
      send: "Kirim",
      sending: "Memproses...",
      applyBtn: "Terapkan ke Kanvas",
      appliedBtn: "Diterapkan",
      serverConnError: "Tidak dapat terhubung ke server AI. Pastikan server berjalan.",
      genericError: "Gagal memproses permintaan AI.",
      saveSettingsError: "Gagal menyimpan pengaturan ke server.",
      saveSettingsOk: "Pengaturan AI Generate & AI TTS diterapkan di server.",
      saveSettingsInvalid: "Pengaturan provider tidak valid.",
      securityNote:
        "API key tetap disimpan aman di sisi server (Secrets / env var) dan tidak pernah dikirim ke browser.",
      saveSettingsBtn: "Terapkan Pengaturan Server",
      savingSettingsBtn: "Menyimpan...",
      available: "Tersedia",
      notConfigured: "Belum disetel",
      stepLabels: {
        bpmn: "1. BPMN Canvas",
        dbml: "2. Skema DBML",
        mock: "3. Data Mockup",
        ui: "4. Visual App",
        project: "5. Arsitektur Proyek",
      },
      prompts: {
        bpmn: [
          "Review alur BPMN dan cari potensi bottleneck atau cabang yang kurang.",
          "Buat alur BPMN lengkap untuk sistem e-commerce dari checkout sampai pengiriman.",
        ],
        dbml: [
          "Tambahkan indeks performa dan kolom audit pada skema DBML ini.",
          "Perbaiki relasi foreign key dan sarankan normalisasi yang lebih bersih.",
        ],
        mock: [
          "Berikan ide skenario data edge-case untuk menguji aplikasi ini.",
          "Buatkan dataset mockup realistis bahasa Indonesia sesuai tabel DBML.",
        ],
        ui: [
          "Buatkan 3 komponen UI reusable (card, tabel, form) lengkap dengan dokumentasi, props, HTML/CSS, dan kode komponen.",
          "Rekomendasikan kombinasi Frontend Framework (React, Next.js, Vue, Nuxt, SvelteKit, Angular, Astro) dan CSS Framework terbaik.",
          "Rancang susunan halaman & route utama berdasarkan entitas DBML.",
        ],
        project: [
          "Bandingkan Feature-Based vs Clean Architecture untuk skala proyek ini.",
          "Rekomendasikan konfigurasi platform, testing, keamanan, dan CI/CD optimal.",
        ],
      },
    },
    tour: {
      tourLabel: "Tour",
      tabFocus: "Fokus Tab",
      fullTour: "Tour Utuh",
      queryDemo: "Query Demo",
      aiStory: "Cerita AI",
      ttsProvider: "Provider TTS",
      script: "Naskah",
      list: "Daftar",
      goal: "Tujuan:",
      explanation: "Penjelasan:",
      prevAria: "Langkah sebelumnya",
      nextAria: "Langkah berikutnya",
      startPresentation: "Mulai Presentasi",
      pause: "Jeda",
      restart: "Ulangi Tour",
      testVoice: "Tes Suara",
      freeChrome: "Chrome Gratis",
      closeAria: "Tutup tour presentasi",
      speedAria: "Kecepatan baca TTS",
      pauseAria: "Jeda pindah setelah penjelasan",
      loadingAudioPrefix: "Membuat suara Bahasa Indonesia (id-ID) via Gemini AI TTS",
      pauseCountdown: "Jeda penjelasan · pindah ke",
      redirectTo: "redirect ke",
    },
    studio: {
      bpmnListTitle: "Daftar Diagram BPMN",
      bpmnProperties: "Properti",
      bpmnCanvasTab: "Kanvas",
      bpmnListTab: "Daftar",
      bpmnPropsTab: "Properti",
      bpmnTourBtn: "Tour Cerita & TTS",
      bpmnExpandBtn: "Jabarkan",
      bpmnSyncDbml: "Sinkron DBML",
      bpmnSyncShort: "DBML",
      bpmnAiImprove: "Sempurnakan Alur dengan AI",
      bpmnElementLabel: "Label Elemen",
      bpmnTypeLabel: "Tipe BPMN",
      bpmnLaneLabel: "Swimlane / Aktor",
      bpmnNotesLabel: "Catatan / Aturan Bisnis",
      dbmlAddTable: "Tambah Tabel",
      dbmlAddCollection: "Tambah Koleksi",
      dbmlSyncFromBpmn: "Sinkron dari BPMN",
      dbmlOptimizeAi: "Optimalkan AI",
      dbmlNextToMock: "Lanjut ke Mock Data",
      dbmlCodeTab: "Kode",
      dbmlErdTab: "Diagram ERD",
      dbmlCollectionTab: "Peta Koleksi",
      mockTablesTitle: "Tabel Mockup",
      mockCollectionsTitle: "Koleksi NoSQL",
      mockOptionsBtn: "Opsi Data",
      mockCloseOptionsBtn: "Tutup Opsi",
      mockDataTab: "Tabel Data",
      mockQueryTab: "Query Console",
      mockObjectsTab: "Objek DB",
      mockExportTab: "Ekspor",
      mockRowsPerTable: "Baris per Tabel",
      mockLocaleLabel: "Bahasa Data",
      mockAiHelp: "Bantu Data / Query AI",
      uiRoutesTitle: "Route Halaman",
      uiComponentsTab: "Komponen & Docs",
      uiGrapesTab: "GrapesJS",
      uiMonacoTab: "Monaco Editor",
      uiPreviewBtn: "Preview Live",
      uiNextProject: "Proyek",
      uiTokensLabel: "Token Desain",
      uiAccentLabel: "Aksen",
      uiPreviewTab: "Pratinjau",
      uiDocsTab: "Docs",
      projectConfigTab: "Konfigurasi",
      projectFilesTab: "File",
      projectEditorTab: "Editor",
      projectFilesCount: "file",
      projectAuditLabel: "audit",
      projectSkillsLabel: "skill AI",
      projectAiAdvice: "Saran Arsitek AI",
      projectCopyTree: "Salin Struktur",
      projectCopied: "Tersalin",
      projectDownloadZip: "Unduh Blueprint .zip",
      projectPreparingZip: "Menyiapkan...",
      projectActivePlatforms: "Target Platform Aktif",
      projectApplyOptimal: "Terapkan Optimal",
      projectReleaseAudit: "Rilis & Audit",
      projectEditContent: "Edit Isi",
      projectDoneEdit: "Selesai Edit",
      projectNewFile: "File Baru",
      projectStructure: "Struktur",
    },
  },
  en: {
    metaTitle: "Rangka — Business System Architecture Studio",
    brand: "Rangka",
    steps: {
      bpmn: "1. BPMN",
      dbml: "2. DBML",
      mock: "3. Mock Data",
      ui: "4. Visual App",
      project: "5. Project",
    },
    stepsShort: {
      bpmn: "BPMN",
      dbml: "DBML",
      mock: "Mock",
      ui: "Visual",
      project: "Project",
    },
    header: {
      dark: "Dark",
      light: "Light",
      toDarkAria: "Enable dark mode",
      toLightAria: "Enable light mode",
      tour: "Tour",
      aiAssistant: "AI Assistant",
      switchLangAria: "Switch language to Bahasa Indonesia",
      switchLangTitle: "Switch language: ID / EN",
    },
    workspace: {
      selectProjectAria: "Select active project",
      manageProject: "Manage",
      manageProjectAria: "Manage or edit active project",
      newProject: "New Project",
      newProjectShort: "New",
      savedNotice: "Changes saved.",
      aiSettingsApplied: "AI Generate & AI TTS provider settings applied.",
    },
    welcome: {
      badge: "End-to-End Business System Studio",
      title: "Welcome to Rangka",
      subtitle:
        "Design complete business systems from process flows to production-ready project blueprints — in one clean workspace.",
      chooseLabel: "Choose your interface language:",
      idTitle: "Bahasa Indonesia",
      idDesc: "Seluruh menu, dokumentasi, Tour, suara TTS, dan Asisten AI dalam Bahasa Indonesia.",
      enTitle: "English",
      enDesc: "Full UI, documentation, interactive Tour, TTS voice, and AI Assistant in English.",
      aiSyncNote:
        "The AI Assistant and Tour narration automatically follow your language choice. Switch anytime from the top bar.",
      ctaId: "Mulai dengan Bahasa Indonesia",
      ctaEn: "Continue in English",
      stages: ["BPMN", "DBML", "Mock Data", "Visual App", "Blueprint"],
    },
    projectModals: {
      manageTitle: "Manage Project",
      manageSubtitle: "Rename, edit description, duplicate, or delete this project.",
      nameLabel: "Project Name",
      descLabel: "Short Description",
      duplicateBtn: "Duplicate",
      deleteBtn: "Delete",
      cancelBtn: "Cancel",
      saveBtn: "Save",
      newTitle: "Create New Project",
      newSubtitle: "Start a fresh workspace with starter BPMN flow and schema.",
      newNamePlaceholder: "Example: Integrated Clinic ERP",
      newDescPlaceholder: "Short summary of goals and system scope...",
      createBtn: "Create Project",
      deleteConfirmTitle: "Delete this project?",
      deleteConfirmDesc: "This action cannot be undone.",
    },
    aiDrawer: {
      title: "AI Assistant & Providers",
      activeContext: "Active context",
      clear: "Clear",
      closeAria: "Close AI Assistant",
      tabChat: "Chat & Canvas",
      tabSettings: "AI & TTS Providers",
      modeChat: "Advice & Discussion",
      modeApply: "Edit Canvas (JSON)",
      configureBtn: "Configure",
      emptyIntro:
        "Ask for architecture advice or choose Edit Canvas (JSON) to directly update the active stage.",
      quickPrompts: "Quick prompt ideas",
      placeholderPrefix: "Write instructions for",
      enterHint: "Press Enter to send",
      send: "Send",
      sending: "Thinking...",
      applyBtn: "Apply to Canvas",
      appliedBtn: "Applied",
      serverConnError: "Unable to reach the AI server. Make sure the server is running.",
      genericError: "Failed to process the AI request.",
      saveSettingsError: "Failed to save settings to the server.",
      saveSettingsOk: "AI Generate & AI TTS settings applied on the server.",
      saveSettingsInvalid: "Invalid provider settings.",
      securityNote:
        "API keys remain securely stored on the server (Secrets / env vars) and are never sent to the browser.",
      saveSettingsBtn: "Apply Server Settings",
      savingSettingsBtn: "Saving...",
      available: "Available",
      notConfigured: "Not configured",
      stepLabels: {
        bpmn: "1. BPMN Canvas",
        dbml: "2. DBML Schema",
        mock: "3. Mock Data",
        ui: "4. Visual App",
        project: "5. Project Architecture",
      },
      prompts: {
        bpmn: [
          "Review this BPMN flow and spot potential bottlenecks or missing branches.",
          "Design a complete e-commerce BPMN flow from checkout through delivery.",
        ],
        dbml: [
          "Add performance indexes and audit columns to this DBML schema.",
          "Refine foreign key relationships and suggest cleaner normalization.",
        ],
        mock: [
          "Suggest edge-case test data scenarios for this application.",
          "Generate a realistic mock dataset matching the current DBML tables.",
        ],
        ui: [
          "Create 3 reusable UI components (card, table, form) with docs, props, HTML/CSS, and framework code.",
          "Recommend the best Frontend Framework (React, Next.js, Vue, Nuxt, SvelteKit, Angular, Astro) and CSS stack.",
          "Plan the primary page routes and layout based on the DBML entities.",
        ],
        project: [
          "Compare Feature-Based vs Clean Architecture for this project scale.",
          "Recommend optimal platform configs, testing, security, and CI/CD setup.",
        ],
      },
    },
    tour: {
      tourLabel: "Tour",
      tabFocus: "Tab Focus",
      fullTour: "Full Tour",
      queryDemo: "Demo Query",
      aiStory: "AI Story",
      ttsProvider: "TTS Provider",
      script: "Script",
      list: "Steps",
      goal: "Goal:",
      explanation: "Explanation:",
      prevAria: "Previous step",
      nextAria: "Next step",
      startPresentation: "Start Presentation",
      pause: "Pause",
      restart: "Replay Tour",
      testVoice: "Test Voice",
      freeChrome: "Chrome Free",
      closeAria: "Close presentation tour",
      speedAria: "TTS speech rate",
      pauseAria: "Pause delay after narration",
      loadingAudioPrefix: "Generating English audio (en-US) via Gemini AI TTS",
      pauseCountdown: "Pause narration · moving to",
      redirectTo: "switching to",
    },
    studio: {
      bpmnListTitle: "BPMN Diagrams",
      bpmnProperties: "Properties",
      bpmnCanvasTab: "Canvas",
      bpmnListTab: "List",
      bpmnPropsTab: "Properties",
      bpmnTourBtn: "Story Tour & TTS",
      bpmnExpandBtn: "Expand",
      bpmnSyncDbml: "Sync DBML",
      bpmnSyncShort: "DBML",
      bpmnAiImprove: "Refine Flow with AI",
      bpmnElementLabel: "Element Label",
      bpmnTypeLabel: "BPMN Type",
      bpmnLaneLabel: "Swimlane / Actor",
      bpmnNotesLabel: "Notes / Business Rules",
      dbmlAddTable: "Add Table",
      dbmlAddCollection: "Add Collection",
      dbmlSyncFromBpmn: "Sync from BPMN",
      dbmlOptimizeAi: "Optimize AI",
      dbmlNextToMock: "Next: Mock Data",
      dbmlCodeTab: "Code",
      dbmlErdTab: "ERD Diagram",
      dbmlCollectionTab: "Collection Map",
      mockTablesTitle: "Mock Tables",
      mockCollectionsTitle: "NoSQL Collections",
      mockOptionsBtn: "Data Options",
      mockCloseOptionsBtn: "Hide Options",
      mockDataTab: "Data Table",
      mockQueryTab: "Query Console",
      mockObjectsTab: "DB Objects",
      mockExportTab: "Export",
      mockRowsPerTable: "Rows per Table",
      mockLocaleLabel: "Data Locale",
      mockAiHelp: "AI Data / Query Help",
      uiRoutesTitle: "Page Routes",
      uiComponentsTab: "Components & Docs",
      uiGrapesTab: "GrapesJS",
      uiMonacoTab: "Monaco Editor",
      uiPreviewBtn: "Live Preview",
      uiNextProject: "Project",
      uiTokensLabel: "Design Tokens",
      uiAccentLabel: "Accent",
      uiPreviewTab: "Preview",
      uiDocsTab: "Docs",
      projectConfigTab: "Configure",
      projectFilesTab: "Files",
      projectEditorTab: "Editor",
      projectFilesCount: "files",
      projectAuditLabel: "audit",
      projectSkillsLabel: "AI skills",
      projectAiAdvice: "AI Architect Advice",
      projectCopyTree: "Copy Tree",
      projectCopied: "Copied",
      projectDownloadZip: "Download Blueprint .zip",
      projectPreparingZip: "Preparing...",
      projectActivePlatforms: "Active Target Platforms",
      projectApplyOptimal: "Apply Optimal",
      projectReleaseAudit: "Release & Audit",
      projectEditContent: "Edit Content",
      projectDoneEdit: "Done Editing",
      projectNewFile: "New File",
      projectStructure: "Structure",
    },
  },
};

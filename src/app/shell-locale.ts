// Shared interface copy. Locale is the verified profile preference or the active
// pre-auth/onboarding screen's explicit choice; never infer a partner's preference.
export type ShellLocale = 'en' | 'ms';
export const shellCopy = {
 en:{navigation:'Main navigation',space:'Our space',signatureFirst:'Every little step',signatureSecond:'brings us closer.',appearance:'Appearance',appearanceOptions:'Appearance options',appearanceHint:'Choose your preferred theme.',system:'System',light:'Pearl',dark:'Midnight',skip:'Skip to main content',phase:'Phase 3.4',unbuilt:'Feature not built yet',connectionError:'Secure connection unavailable. Try again.',signOutError:'Sign-out could not be confirmed. Please try again.'},
 ms:{navigation:'Navigasi utama',space:'Ruang kita',signatureFirst:'Setiap langkah kecil',signatureSecond:'mendekatkan kita.',appearance:'Paparan',appearanceOptions:'Pilihan paparan',appearanceHint:'Pilih tema pilihan anda.',system:'Sistem',light:'Pearl',dark:'Midnight',skip:'Langkau ke kandungan utama',phase:'Fasa 3.4',unbuilt:'Ciri ini belum dibina',connectionError:'Sambungan selamat tidak tersedia. Cuba lagi.',signOutError:'Log keluar tidak dapat disahkan. Sila cuba lagi.'}
} as const;

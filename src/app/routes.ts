import { House, Wallet, Gem, Heart, Ellipsis } from 'lucide-react';
import type {ShellLocale} from './shell-locale';

export const sections = [
  { id: 'home', label: 'Home', Icon: House, title: 'Our next chapter.', description: 'Your shared overview will bring together savings, wedding milestones and upcoming tasks.', phase: 'Phase 4' },
  { id: 'savings', label: 'Savings', Icon: Wallet, title: 'Every little step.', description: 'Our savings goals, contributions and transaction ledger will live here.', phase: 'Phase 5' },
  { id: 'wedding', label: 'Wedding', Icon: Gem, title: 'The day we dream of.', description: 'Wedding budgets, hantaran, tasks, vendors and guests will be organized here.', phase: 'Phases 6–7' },
  { id: 'journey', label: 'Journey', Icon: Heart, title: 'Our story, together.', description: 'A private space for memories, anniversaries and shared dreams.', phase: 'Phase 8' },
  { id: 'more', label: 'More', Icon: Ellipsis, title: 'A little more of us.', description: 'Couple profiles, settings and future planning will be available here.', phase: 'Phases 3 & 8' },
] as const;

export type SectionId = typeof sections[number]['id'];

export function readSection(): SectionId {
  const id = window.location.hash.slice(1);
  return sections.find(section => section.id === id)?.id ?? 'home';
}

const malaySections = {
 home:{label:'Utama',title:'Bab seterusnya kita.',description:'Ringkasan bersama menghimpunkan simpanan, detik perkahwinan dan tugasan akan datang.',phase:'Fasa 4'},
 savings:{label:'Simpanan',title:'Setiap langkah kecil.',description:'Sasaran simpanan, sumbangan dan rekod transaksi kita di sini.',phase:'Fasa 5'},
 wedding:{label:'Kahwin',title:'Hari yang kita impikan.',description:'Bajet perkahwinan, hantaran, tugasan, vendor dan tetamu akan disusun di sini.',phase:'Fasa 6–7'},
 journey:{label:'Kisah Kita',title:'Kisah kita, bersama.',description:'Ruang peribadi untuk kenangan, ulang tahun dan impian bersama.',phase:'Fasa 8'},
 more:{label:'Lagi',title:'Sedikit lagi tentang kita.',description:'Profil pasangan, tetapan dan rancangan masa depan akan tersedia di sini.',phase:'Fasa 3 & 8'}
} satisfies Record<SectionId,{label:string;title:string;description:string;phase:string}>;
export function localizedSection(id:SectionId,locale:ShellLocale){
 const section=sections.find(item=>item.id===id)!;
 return locale==='ms'?{...section,...malaySections[id]}:section;
}

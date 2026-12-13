import { House, Wallet, Gem, Heart, Ellipsis } from 'lucide-react';
import type {ShellLocale} from './shell-locale';

export const sections = [
  { id: 'home', label: 'Home', Icon: House, title: 'Our next chapter.', description: 'Your shared overview will bring together savings, wedding milestones and upcoming tasks.' },
  { id: 'savings', label: 'Savings', Icon: Wallet, title: 'Every little step.', description: 'Our savings goals, contributions and transaction ledger will live here.' },
  { id: 'wedding', label: 'Wedding', Icon: Gem, title: 'The day we dream of.', description: 'Wedding budgets, hantaran, tasks, vendors and guests will be organized here.' },
  { id: 'journey', label: 'Journey', Icon: Heart, title: 'Our story, together.', description: 'A private space for memories, anniversaries and shared dreams.' },
  { id: 'more', label: 'More', Icon: Ellipsis, title: 'A little more of us.', description: 'Couple profiles, settings and future planning will be available here.' },
] as const;

export type SectionId = typeof sections[number]['id'];

export function readSection(): SectionId {
  const id = window.location.hash.slice(1);
  return sections.find(section => section.id === id)?.id ?? 'home';
}

const malaySections = {
 home:{label:'Utama',title:'Bab seterusnya kita.',description:'Ringkasan bersama menghimpunkan simpanan, detik perkahwinan dan tugasan akan datang.'},
 savings:{label:'Simpanan',title:'Setiap langkah kecil.',description:'Sasaran simpanan, sumbangan dan rekod transaksi kita di sini.'},
 wedding:{label:'Kahwin',title:'Hari yang kita impikan.',description:'Bajet perkahwinan, hantaran, tugasan, vendor dan tetamu akan disusun di sini.'},
 journey:{label:'Kisah Kita',title:'Kisah kita, bersama.',description:'Ruang peribadi untuk kenangan, ulang tahun dan impian bersama.'},
 more:{label:'Lagi',title:'Sedikit lagi tentang kita.',description:'Profil pasangan, tetapan dan rancangan masa depan akan tersedia di sini.'}
} satisfies Record<SectionId,{label:string;title:string;description:string}>;
export function localizedSection(id:SectionId,locale:ShellLocale){
 const section=sections.find(item=>item.id===id)!;
 return locale==='ms'?{...section,...malaySections[id]}:section;
}

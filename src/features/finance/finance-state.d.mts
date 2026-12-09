export type ContributionSummary={youSen:number;partnerSen:number|null;combinedSen:number;unallocatedSen:number;partnerState:'connected'|'not_connected'};
export function isContributionSummary(v:unknown):v is ContributionSummary;
export type FinanceSummary={currency:'MYR';balanceSen:number|null;targetSen:number|null;revision:number;state:'unconfigured'|'target_only'|'no_target'|'zero'|'in_progress'|'achieved';progressTenths:string|null;fillTenths:number|null;remainingSen:number|null;surplusSen:number|null;verifiedAt:number;contributions?:ContributionSummary};
export function parseAmount(v:unknown):number|null;
export function isSummary(v:unknown):v is FinanceSummary;
export function formatSen(sen:number,locale?:'en'|'ms'):string;
export function formatProgress(tenths:string,locale?:'en'|'ms'):string;
export function initialPrivacy(storage:Pick<Storage,'getItem'>):boolean;
export function canKeepSummary(receivedAt:number,now:number):boolean;

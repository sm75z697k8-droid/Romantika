import {createContext,useContext,useRef,type ReactNode,type RefObject} from 'react';
import type {PendingContribution} from './contribution-client.mjs';
// Memory only, scoped to the authorized application shell. Survives tab
// navigation and privacy toggles, never persisted in browser storage.
type State={pending:PendingContribution|null;inFlight:boolean};
const Context=createContext<RefObject<State>|null>(null);
export function ContributionSession({children}:{children:ReactNode}){
 const state=useRef<State>({pending:null,inFlight:false});
 return <Context.Provider value={state}>{children}</Context.Provider>;
}
export function useContributionSession(){
 const local=useRef<State>({pending:null,inFlight:false});
 return useContext(Context)??local;
}

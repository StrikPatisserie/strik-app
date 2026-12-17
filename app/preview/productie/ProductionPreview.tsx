"use client";

import {canonicalDepartmentId} from "../../productie/planningDepartments";

/* eslint-disable @next/next/no-img-element -- private authenticated offer images retain their existing source URL. */

import Link from "next/link";
import dynamic from "next/dynamic";
import useScreenLayout from "../../productie/useScreenLayout";
import usePhysicalKeyboard from "../../productie/usePhysicalKeyboard";
import useTaskDrag, {taskDropBefore} from "../../productie/useTaskDrag";
import useProductionUpdates from "../../productie/useProductionUpdates";
import {decodeReloadView,RELOAD_VIEW_KEY} from "../../productie/productionUpdates";
import QuickTaskCompletion from "../../productie/QuickTaskCompletion";
import CompletedQuantityForm from "../../productie/CompletedQuantityForm";
import TaskWorkPanel,{WorkClock,PreparationControl,RecipeWorkHistory} from "../../productie/TaskWorkPanel";
import {applyWorkCommand} from "../../productie/workCommands";
import {productionDay,type WorkCommand} from "../../productie/productionWork";
import {departmentDayWork,taskWorkSummary} from "../../productie/workSummary";
import WeddingWeekLane from "../../productie/WeddingWeekLane";
import QuickRecipeForm from "../../productie/QuickRecipeForm";
import RecipeReferences from "../../productie/RecipeReferences";
import ProductionStageForm from "../../productie/ProductionStageForm";
import ProductionStepsField from "../../productie/ProductionStepsField";
import ProductionPartyPicker, { selectedPartySources } from "../../productie/ProductionPartyPicker";
import { productionRoute, productionUnit, remainingParty, stageParties } from "../../productie/planning";
import PlanningInspector from "../../productie/PlanningInspector";
import { combineMaterialTasks, earlierPreparations } from "../../productie/materialPlanning";
import n from "../../productie/newPlanning.module.css";
import ProductionRequests from "../../productie/ProductionRequests";
import OperationalDialog from "../../productie/OperationalDialog";
import {applyProductionRequest,type RequestCommand} from "../../productie/requestPlanning";
import ProductionWeekOffer from "../../productie/ProductionWeekOffer";
import ProductionItemPicker from "../../productie/ProductionItemPicker";
import SearchableChoice from "../../productie/SearchableChoice";
import { recipeGroups, recipeLinks, recipeDayClusters, recipeTaskClusters, reorderDayTasks, type RecipeTaskCluster } from "../../productie/recipeGroups";
import CleaningWeekLane from "../../productie/CleaningWeekLane";
import LetterProductionWeekLane from "../../productie/LetterProductionWeekLane";
import DecorationChecks from "../../productie/DecorationChecks";
import { applyDecorationCommand, type DecorationCommand } from "../../productie/decorationPlanning";
import { scheduleWedding, type WeddingProductionOrder } from "../../productie/weddingPlanning";
const OfferManager=dynamic(()=>import("../../bakkerij/recepturen/RecepturenApp"),{loading:()=> <p role="status">Aanbiedingbeheer laden…</p>});
const ProductionWeekArchive=dynamic(()=>import("../../productie/ProductionWeekArchive"),{loading:()=> <p role="status">Weekarchief laden…</p>});
const ProductionStaffing=dynamic(()=>import("../../productie/ProductionStaffing"),{loading:()=> <p role="status">Rooster laden…</p>});
import Icon, { type IconName } from "../../productie/ProductionIcon";
import ProductionNavigation, { ProductionMobileNavigation } from "../../productie/ProductionNavigation";
import { productionView, type ProductionView } from "../../productie/navigation";
import { productionDayRhythm, plannedOperation } from "../../productie/dayRhythm";
import { Fragment, createContext, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import {
  addDays, addItem, applyCleaningCommand, BOARDS, completedOutput, dateLabel, DEPARTMENTS,
  departmentsFor, durationLabel, KIND_LABELS, linkRecipe, moveTasks, removePlannedTask, recipeProductionTasks, removeRecipeProduction,
  STATUS_LABELS, taskIssues, transitionTask, weekLabel, weekNumber, requiredTaskIds,
  mondayOf, matchesProductionSearch, canonicalBoardId, type BoardId, type DepartmentId, type Item, type ItemKind, type ItemUnit,
  type PreviewState, type Task, type TaskStatus, type CleaningCommand,
} from "../../productie/planning";
import { DEMO_TODAY, DEMO_WEEK, demoIngredients, demoRecipes, initialPreviewState, PREVIEW_STORAGE_KEY } from "./sampleData";
import s from "./production.module.css";
import { validWorkspace, type LiveWorkspace } from "../../productie/workspaceData";
import { buildRecipePlan, defaultPreparationChoices, preparationProposal, currentPlanCommand, recipePlanChanges, recipePlanUpdateBlock, refreshRecipePlan, type PlanCommand, type PreparationChoice } from "../../productie/recipePlanning";
const BirthdayScreensaver=dynamic(()=>import("../../productie/BirthdayScreensaver"));
const BakeryScreenMessages=dynamic(()=>import("../../productie/BakeryScreenMessages"));
const ProductionInventory=dynamic(()=>import("../../productie/ProductionInventory"));
const WorkspaceContext = createContext({ demo:true, recipes:demoRecipes, canManage:true, saving:false });

const DEPARTMENT_BADGES: Record<DepartmentId | "cleaning", { label: string; icon: IconName }> = {
  dessert: { label: "FRUIT", icon: "fruit" },
  luxe: { label: "GBK", icon: "pastry" },
  kapsel: { label: "KPSL", icon: "cake" },
  slagroom: { label: "SLGR", icon: "cream" },
  bruidstaarten: { label: "TAARTEN", icon: "wedding" },
  bak: { label: "BAK", icon: "oven" },
  brood: { label: "BROOD", icon: "bread" },
  ijs: { label: "IJS", icon: "icecream" },
  chocolade: { label: "CHOCO", icon: "chocolate" },
  cleaning: { label: "SCHNMK", icon: "cleaning" },
};

function departmentBadge(id: DepartmentId | "cleaning") {
  const badge = DEPARTMENT_BADGES[id];
  return <><Icon name={badge.icon} size={18} /><span>{badge.label}</span></>;
}

type View = ProductionView;
type Modal = { type: "task"; date?: string; departmentId?: DepartmentId; fromCell?: boolean; itemId?: string; priorId?: string; refreshId?: string } | { type: "item"; returnTo?:{date?:string;departmentId?:DepartmentId;fromCell?:boolean} } | { type: "complete"; id: string } | { type: "correct-output"; id: string } | { type: "detail"; id: string; advanced?: boolean; preparationDate?: string } | { type: "item-detail"; id: string } | { type: "attention" } | { type: "reset" } | {type:"offer";week:string;imageUrl:string;label:string} | {type:"offer-manage";week:string} | {type:"cleaning";date:string;edit?:boolean} | null;
const NAV: { id: View; label: string; icon: IconName }[] = [
  { id: "planning", label: "Weekplanning", icon: "grid" },
  { id: "catalog", label: "Producten & onderdelen", icon: "box" },
  { id: "recipes", label: "Recepten", icon: "book" },
  { id: "ingredients", label: "Grondstoffen", icon: "leaf" },
  { id: "stock", label: "Voorraadbeheer", icon: "stock" },
];

function ModalFrame({ title, subtitle, children, onClose, wide }: { title: string; wide?:boolean; subtitle?: string; children: ReactNode; onClose: () => void }) {
  const { demo } = useContext(WorkspaceContext);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} data-production-content className={`${s.dialog} ${wide?s.dialogWide:""}`} onCancel={e => { e.preventDefault(); onClose(); }} onClick={e => { if (e.target === e.currentTarget) onClose(); }} aria-label={title}>
    <header className={s.dialogHeader}><div><span className={s.eyebrow}>STRAK gepland{demo ? " · preview" : ""}</span><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div><button type="button" className={s.iconButton} onClick={onClose} aria-label="Sluiten"><Icon name="close" /></button></header>
    {children}
  </dialog>;
}

function DayRhythm({board,date}:{board:BoardId;date:string}) {
  const blocks=productionDayRhythm(board,date);
  if(!blocks.length)return null;
  return <div className={s.dayRhythm} role="group" aria-label={`Vast dagritme · ${dateLabel(date,true)}`}>{blocks.map(block=><div key={block.id} className={s[`rhythm_${block.id}`]} title={block.note}><small>{block.start}–{block.end}</small><b>{block.label}</b></div>)}</div>;
}

function quantity(value: number) { return value.toLocaleString("nl-NL", { maximumFractionDigits: 1 }); }
function workDuration(minutes:number) {
  const rounded=Math.round(minutes),hours=Math.floor(rounded/60),rest=rounded%60;
  if(minutes>0&&rounded===0)return "<1m";
  return hours?`${hours}u${rest?String(rest).padStart(2,"0"):""}`:rounded?`${rounded}m`:"0u";
}
function workTotalLabel(minutes:number,missing:number) { return missing&&minutes===0?"—":`${missing?"≥":""}${workDuration(minutes)}`; }
function departmentName(id: DepartmentId) { return DEPARTMENTS.find(d => d.id === id)?.name || id; }
function newId(prefix: string) { return `${prefix}-${crypto.randomUUID()}`; }

export default function ProductionPreview({accountId,live,onRefresh,initialView="planning",initialLayout="current",initialBoard,initialDepartment,initialWeek,initialTask,releaseVersion="development",connectionHealthy=true}:{accountId?:string;releaseVersion?:string;connectionHealthy?:boolean;live?:LiveWorkspace;onRefresh?:()=>Promise<void>;initialView?:string;initialLayout?:"current"|"new";initialBoard?:BoardId;initialDepartment?:DepartmentId;initialWeek?:string;initialTask?:string}) {
  const demo = !live, canManage = !live || live.canManage;
  const canManageData = !live || (live.canManageData ?? live.canManage);
  const [quickRecipeItem,setQuickRecipeItem]=useState<string|null>(null);
  const [quickRecipeTask,setQuickRecipeTask]=useState<string|undefined>();
  const today = live?.today || DEMO_TODAY;
  const recipeList = live?.recipes || demoRecipes;
  const ingredientList = live?.ingredients || demoIngredients;
  const [state, setState] = useState<PreviewState>(()=>live?.state || initialPreviewState());
  const revisionRef = useRef(live?.revision || 0);
  const savingRef = useRef(false);
  const [saving,setSaving] = useState(false);
  const [syncedAt,setSyncedAt] = useState(live?.updatedAt || "");
  const [hydrated, setHydrated] = useState(false);
  const [view, setView] = useState<View>(()=>productionView(initialView));
  const [board, setBoard] = useState<BoardId>(()=>canonicalBoardId(initialBoard && (!live || departmentsFor(initialBoard).some(d=>live.departments.includes(d.id))) ? initialBoard : live && !live.departments.includes("dessert") ? (live.departments.includes("bak") || live.departments.includes("brood") ? "bak" : "chocolade") : "patisserie"));
  const [weekAnchor, setWeek] = useState(()=>initialWeek || (demo ? DEMO_WEEK : mondayOf(today)));
  const [referenceView,setReferenceView]=useState<"recipes"|"thicknesses">("recipes");
  const [thicknessAdd,setThicknessAdd]=useState(0);
  const [layout,setLayout]=useState(initialLayout);
  const newLayout=layout==="new";
  const [collapsed,setCollapsed]=useState<string[]>([]);
  const [period,setPeriod]=useState<"week"|"day">("week");
  const [department, setDepartment] = useState<DepartmentId | "all">(canonicalDepartmentId(initialDepartment || "all"));
  const [statusFilter, setStatusFilter] = useState("all");
  const [showFilters, setShowFilters] = useState(false);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const effectiveStatusFilter = newLayout ? "all" : statusFilter;
  const [day, setDay] = useState(today);
  const week=period==="day"?mondayOf(day):weekAnchor;
  const [menuCollapsed, setMenuCollapsed] = useState(true);
  const layoutKey = `${period}:${period === "day" ? day : week}:${board}:${department}:${effectiveStatusFilter}`;
  const {frameRef,workspaceRef}=useScreenLayout(false,false,layoutKey,view==="planning");
  const {physicalKeyboard,setPhysicalKeyboard,storageError:keyboardStorageError}=usePhysicalKeyboard(frameRef);
  const [largeText, setLargeText] = useState(false);
  const [weekend, setWeekend] = useState(false);
  const [modal, setModal] = useState<Modal>(()=>initialTask && live?.state.tasks.some(task=>task.id===initialTask) ? {type:"detail",id:initialTask} : null);
  const [message, setMessage] = useState("");
  const [notificationError, setNotificationError] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [kindFilter, setKindFilter] = useState("all");
  const [dragged, setDragged] = useState<string | null>(null);
  const [movingTask,setMovingTask]=useState<string|null>(null);
  const touchDrag=useTaskDrag({frameRef,enabled:view==="planning"&&canManage&&!saving&&(!modal||newLayout&&modal.type==="detail"&&!modal.advanced)&&!quickRecipeItem,onMove:move,onDragChange:setDragged});
  const updatePending=useProductionUpdates({enabled:!demo&&view==="planning",clientVersion:releaseVersion,serverVersion:live?.appVersion,blocked:saving||searchOpen||!!modal||!!quickRecipeItem||!!dragged||!connectionHealthy,view:{week,day,board,department,statusFilter:effectiveStatusFilter,wall:menuCollapsed,weekend,period}});
  useEffect(() => {
    const updateFullscreen = () => setIsFullscreen(!!document.fullscreenElement);
    updateFullscreen();
    document.addEventListener("fullscreenchange", updateFullscreen);
    return () => document.removeEventListener("fullscreenchange", updateFullscreen);
  }, []);
  useEffect(()=>{
    if(demo)return;
    try{
      const saved=decodeReloadView(sessionStorage.getItem(RELOAD_VIEW_KEY),location.pathname+location.search,Date.now());
      sessionStorage.removeItem(RELOAD_VIEW_KEY);
      if(saved&&(!live||departmentsFor(saved.board).some(d=>live.departments.includes(d.id)))){
        setPeriod(saved.period || "week");setWeek(saved.period==="day"?mondayOf(saved.day):saved.week);setDay(saved.day);setBoard(canonicalBoardId(saved.board));setDepartment(canonicalDepartmentId(saved.department));setStatusFilter(saved.statusFilter);setWeekend(saved.weekend);
      }
    }catch{/* No planner snapshot is ever restored from browser storage. */}
  // Restore view preferences once; subsequent data always comes from the API.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[demo]);


  useEffect(() => {
    if (!demo) return;
    // Fictitious demo data only; never reads or writes the live recipe API.
    try {
      const raw = localStorage.getItem(PREVIEW_STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        // Use only states written by this preview build. Full domain validation
        // is performed before committing changes; corrupt storage is discarded.
        if (isPreviewState(saved)) setState(saved);
      }
    } catch { setStorageError(true); }
    setHydrated(true);
  }, [demo]);
  useEffect(() => {
    if (!demo || !hydrated) return;
    try { localStorage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify(state)); setStorageError(false); }
    catch { setStorageError(true); }
  }, [state, hydrated, demo]);
  useEffect(()=>{
    if (live && !saving && !savingRef.current && !dragged && (!modal || modal.type === "task" || newLayout && modal.type === "detail" && !modal.advanced) && !quickRecipeItem && live.revision>=revisionRef.current) {
      setState(live.state); revisionRef.current=live.revision; setSyncedAt(live.updatedAt);
    }
  },[live,saving,modal,quickRecipeItem,dragged,newLayout]);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 6000);
    return () => clearTimeout(timer);
  }, [message]);

  const days = period==="day"?[day]:Array.from({ length: weekend ? 7 : 6 }, (_, i) => addDays(week, i));
  const boardDepartments = useMemo(()=>departmentsFor(board),[board]);
  const visibleDepartments = boardDepartments.filter(d => department === "all" || d.id === department);
  const weekTasks = useMemo(()=>state.tasks.filter(t => t.date >= week && t.date <= addDays(week, 6) && boardDepartments.some(d => d.id === t.departmentId)),[state.tasks,week,boardDepartments]);
  const taskGroups = useMemo(() => recipeGroups(state.tasks, state.items), [state.tasks, state.items]);
  const taskRecipeLinks = useMemo(() => recipeLinks(state.tasks, state.items), [state.tasks, state.items]);
  const preparationDates = useMemo(() => new Map(state.tasks.map(task => [task.id, [...new Set(earlierPreparations(state, task).filter(row => row.status !== "done").map(row => row.date))]])), [state]);
  const dailyWork = useMemo(() => departmentDayWork({...state,tasks:weekTasks},recipeList), [state,weekTasks,recipeList]);
  const preparationRoots=useMemo(()=>new Set(state.tasks.flatMap(task=>task.generatedFor?[task.generatedFor]:[])),[state.tasks]);
  const end = addDays(week, 6);
  const recipeUpdates=useMemo(()=>new Map(weekTasks.filter(t=>!t.generatedFor && !t.dependsOn && (t.recipePlan || state.tasks.some(c=>c.generatedFor===t.id))).map(t=>[t.id,recipePlanChanges(state,recipeList,t)]).filter(([,review])=>typeof review!=="string" && review.changed) as [string,ReturnType<typeof recipePlanChanges>][]),[state,recipeList,weekTasks]);
  const filtered = state.tasks.filter(t => (period==="day"?t.date===day:t.date >= week && t.date <= end && (weekend || t.date !== end)) && visibleDepartments.some(d => d.id === t.departmentId))
    .filter(t => effectiveStatusFilter === "all" || (effectiveStatusFilter === "open" ? t.status !== "done" : effectiveStatusFilter === "attention" ? (taskIssues(t, state.tasks,state.items).length > 0 || recipeUpdates.has(t.id)) : t.status === effectiveStatusFilter))
    .filter(t => !query || `${state.items.find(i => i.id === t.itemId)?.name} ${t.operation} ${t.note}`.toLocaleLowerCase("nl-NL").includes(query.toLocaleLowerCase("nl-NL")));

  const attention = weekTasks.filter(t => !t.weddingCode && t.status !== "done" && (taskIssues(t, state.tasks,state.items).length || recipeUpdates.has(t.id)));
  const done = weekTasks.filter(t => t.status === "done").length;
  const output = useMemo(() => completedOutput(state.items, state.tasks), [state]);
  const catalog = state.items.filter(i => (department === "all" || i.departmentId === department) && (kindFilter === "all" || i.kind === kindFilter) && matchesProductionSearch(query,[i.name,i.articleNumber,i.note]));

  function notify(text: string, error = false) { setNotificationError(error); setMessage(text); }
  function navigate(next: View) { setMenuCollapsed(true); setView(next); setQuery(""); setDepartment("all"); setKindFilter("all"); }
  function chooseBoard(id: BoardId) { setBoard(canonicalBoardId(id)); setDepartment("all"); }
  function shiftWeek(direction: number) { const next = addDays(week, direction * 7); setWeek(next); setDay(next); }
  function choosePeriod(next:"week"|"day") {
    if(next==="day"&&mondayOf(day)!==week)setDay(week);
    if(next==="week"){setWeek(week);if(day===addDays(week,6))setWeekend(true);}
    setPeriod(next);
  }
  function shiftPeriod(direction:number) {
    if(period==="week"){shiftWeek(direction);return;}
    const next=addDays(day,direction);
    setDay(next);setWeek(mondayOf(next));
  }
  async function persist(next:PreviewState, success:string,command?:PlanCommand,replaceTaskId?:string,options?:{optimistic?:boolean;request?:{url:string;body:Record<string,unknown>}}):Promise<string|undefined> {
    if (live?.readOnlyPreview) return "Deze lokale preview is alleen-lezen.";
    if (savingRef.current) return "Wacht tot de vorige wijziging is opgeslagen.";
    if (demo) { setState(next); notify(success); return; }
    const before=state;
    let refreshAfterFailure=false;
    const controller=options?.optimistic?new AbortController():undefined;
    const timeout=controller?setTimeout(()=>controller.abort(),15000):undefined;
    savingRef.current=true; setSaving(true);
    if(options?.optimistic)setState(next);
    try {
      const response=await fetch(options?.request?.url || (command?"/api/productie/plan":"/api/productie"),{method:options?.request||command?"POST":"PUT",headers:{"Content-Type":"application/json"},signal:controller?.signal,body:JSON.stringify(options?.request?{...options.request.body,revision:revisionRef.current}:command?{revision:revisionRef.current,recipeRevision:live?.recipeRevision,command,...(replaceTaskId?{replaceTaskId}:{})}:{revision:revisionRef.current,state:next})});
      const data=await response.json();
      if (!response.ok) throw Error(data.message || "Opslaan is mislukt; je wijziging is niet opgeslagen.");
      revisionRef.current=data.revision; setState(data.state); setSyncedAt(data.updatedAt); notify(success);
    } catch(e) {
      if(options?.optimistic){setState(before);refreshAfterFailure=true;}
      const error=controller?.signal.aborted?"Opslaan duurt te lang. De planning wordt opnieuw opgehaald.":(e as Error).message; notify(error,true); return error;
    }
    finally { clearTimeout(timeout); savingRef.current=false; setSaving(false); if(refreshAfterFailure)void onRefresh?.(); }
  }
  async function previewRequest(command:RequestCommand) {
    if(live?.readOnlyPreview&&command.kind!=="plan")throw Error("In deze lokale test kun je alleen verzoeken inplannen.");
    const next=applyProductionRequest(state,recipeList,command,"Preview",new Date().toISOString(),newId("request"));
    if(live?.readOnlyPreview){
      setState(next);
      notify("Toegevoegd aan deze lokale test · herladen herstelt de bron.");
      return;
    }
    const error=await persist(next,command.kind==="plan"?"Toegevoegd aan de planning.":"Verzoek opgeslagen.");
    if(error)throw Error(error);
  }
  async function work(command:WorkCommand):Promise<string|undefined> {
    if(live?.readOnlyPreview)return "Deze lokale preview is alleen-lezen.";
    if(savingRef.current)return "Wacht tot de vorige wijziging is opgeslagen.";
    if(demo){try{setState(applyWorkCommand(state,recipeList,command,DEPARTMENTS.map(d=>d.id),"preview",crypto.randomUUID(),new Date().toISOString()));return;}catch(e){return (e as Error).message;}}
    savingRef.current=true;setSaving(true);
    try{
      const response=await fetch("/api/productie/werk",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:crypto.randomUUID(),revision:revisionRef.current,command})}),data=await response.json();
      if(!response.ok)throw Error(data.message||"Opslaan mislukt.");
      revisionRef.current=data.revision;setState(data.state);setSyncedAt(data.updatedAt);
    }catch(e){const error=(e as Error).message;notify(error,true);return error;}finally{savingRef.current=false;setSaving(false);}
  }
  async function changeStatus(id:string,status:TaskStatus){
    if(status==="done"){
      if(!live?.readOnlyPreview&&state.productionWork?.timers?.[id]?.runningSince){const error=await work({kind:"pause",taskId:id});if(error)return error;}
      setModal({type:"complete",id});return;
    }
    if(status==="active"){setModal({type:"detail",id});return;}
    if(state.productionWork?.timers?.[id]||state.productionWork?.completions?.[id])return work({kind:"reopen",taskId:id});
    try{return await persist({...state,tasks:transitionTask(state.tasks,id,status,state.items)},"Status opgeslagen.");}catch(e){return (e as Error).message;}
  }
  async function fullscreen(){try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{notify("Volledig scherm is niet beschikbaar in deze browser.",true);}}
  async function move(id:string,date:string,departmentId:DepartmentId,beforeId?:string|null) {
    if(savingRef.current)return "Wacht tot de vorige wijziging is opgeslagen.";
    const previousDay=day;
    try {
      const ids: string[] = id.startsWith("preparation:") ? JSON.parse(id.slice("preparation:".length)) : [id];
      const sameLane=ids.every(id=>state.tasks.some(task=>task.id===id&&task.date===date&&task.departmentId===departmentId));
      if(sameLane&&beforeId===undefined){setDragged(null);return;}
      if(departmentId==="bruidstaarten")throw Error("Kies een productieafdeling voor deze taak.");
      let tasks=sameLane?state.tasks:moveTasks(state.tasks,ids,date,departmentId);
      if(beforeId!==undefined)tasks=reorderDayTasks(tasks,ids,date,departmentId,beforeId,taskRecipeLinks);
      const next={...state,tasks};
      setMovingTask(id);setDay(date);
      const error=await persist(next,sameLane?"Volgorde opgeslagen.":`Taak verplaatst naar ${dateLabel(date,true)}.`,undefined,undefined,{optimistic:true});
      if(error)setDay(current=>current===date?previousDay:current);
      return error;
    }
    catch(e) { const error=(e as Error).message; notify(error,true); return error; }
    finally { setDragged(null);setMovingTask(null); }
  }
  async function remove(id:string,wholeProduction=false) {
    try {
      const next={...state,tasks:wholeProduction?removeRecipeProduction(state.tasks,id):removePlannedTask(state.tasks,id)};
      if (demo) next.removedTasks=[...(state.removedTasks || []),...state.tasks.filter(t=>!next.tasks.some(n=>n.id===t.id)).map(task=>({task,removedAt:new Date().toISOString(),removedBy:"preview"}))];
      const error=await persist(next,wholeProduction?`${state.tasks.length-next.tasks.length} taken uit deze receptproductie verwijderd.`:"Geplande taak verwijderd.");
      if (!error) setModal(null);
      return error;
    } catch(e) { return (e as Error).message; }
  }
  async function clean(command:CleaningCommand):Promise<string|undefined> {
    if(savingRef.current)return "Wacht tot de vorige wijziging is opgeslagen.";
    const message=command.kind==="check"?(command.done?"Schoonmaaktaak afgevinkt.":"Schoonmaaktaak heropend."):"Schoonmaakplanning opgeslagen.";
    const moving=command.kind==="move",previousDay=day;
    try {
      const next=moving||demo?{...state,cleaning:applyCleaningCommand(state.cleaning || [],command,"preview",new Date().toISOString(),()=>newId("cleaning-check"))}:state;
      if(moving)setDay(command.to);
      const error=await persist(next,message,undefined,undefined,{optimistic:moving,request:{url:"/api/productie/schoonmaak",body:{command}}});
      if(error&&moving)setDay(current=>current===command.to?previousDay:current);
      return error;
    } catch(e) { const error=(e as Error).message;notify(error,true);return error; }
  }
  async function checkDecoration(command:DecorationCommand):Promise<string|undefined> {
    try {
      const next=demo?applyDecorationCommand(state,recipeList,command,"preview",new Date().toISOString(),()=>newId("decoration")):state;
      return await persist(next,"Decoratiecontrole opgeslagen.",undefined,undefined,{request:{url:"/api/productie/decoraties",body:{command}}});
    }catch(cause){return cause instanceof Error?cause.message:"Opslaan mislukt.";}
  }
  async function restore(id:string) {
    try {
      const tasks:Task[]=[],seen=new Set<string>();
      function collect(id:string) {
        if(state.tasks.some(t=>t.id===id)||seen.has(id))return;
        seen.add(id);const task=state.removedTasks?.find(r=>r.task.id===id)?.task;
        if(!task)throw Error("Een benodigde verwijderde taak ontbreekt. Controleer de oorspronkelijke planning.");
        for(const dependency of requiredTaskIds(task))collect(dependency);
        tasks.push(task);
      }
      collect(id);
      await persist({...state,tasks:[...state.tasks,...tasks],removedTasks:state.removedTasks?.filter(r=>!seen.has(r.task.id))},"Geplande taak en benodigde voorbereiding hersteld.");
    }catch(error){notify((error as Error).message,true);}
  }
  async function returnToRequests(id:string) {
    if(savingRef.current)return "Wacht tot de vorige wijziging is opgeslagen.";
    try {
      const command:RequestCommand={kind:"return",id};
      const next=applyProductionRequest(state,recipeList,command,"Preview",new Date().toISOString(),newId("request"));
      const error=await persist(next,"Teruggezet naar productieverzoeken.",undefined,undefined,{request:{url:"/api/productie/verzoeken",body:{command}}});
      if(!error)setModal(null);
      return error;
    }catch(error){return (error as Error).message;}
  }
  async function plan(command:PlanCommand,refreshId?:string) {
    try {
      const next=refreshId?refreshRecipePlan(state,recipeList,refreshId,command):buildRecipePlan(state,recipeList,command),count=next.tasks.length-state.tasks.length;
      const error=await persist(next,refreshId?"Planning bijgewerkt met het actuele recept.":count>1?`${count} taken met berekende halffabricaten ingepland.`:"Taak toegevoegd.",command,refreshId);
      if(!error) {setModal(null);navigate("planning");const dep=DEPARTMENTS.find(d=>d.id===command.task.departmentId)!;chooseBoard(dep.board);setWeek(mondayOf(command.task.date));setDay(command.task.date);}
      return error;
    }catch(error){return(error as Error).message;}
  }
  async function updateWedding(order:WeddingProductionOrder,date:string,status:TaskStatus) {
    if(savingRef.current)return "Wacht tot de vorige wijziging is opgeslagen.";
    const current=state.tasks.find(task=>task.weddingCode?.toLowerCase()===order.code.toLowerCase());
    const moving=(current?.date || order.date)!==date,previousDay=day;
    try {
      const next=moving||demo?scheduleWedding(state,order,date,status):state;
      if(moving)setDay(date);
      const error=await persist(next,"Bruidstaartplanning opgeslagen.",undefined,undefined,{optimistic:moving,request:{url:"/api/productie/weddings",body:{code:order.code,date,status}}});
      if(error&&moving)setDay(current=>current===date?previousDay:current);
      return error;
    } catch(e) { const error=(e as Error).message;notify(error,true);return error; }
  }
  const offerWeek = mondayOf(today);
  const canBakery=!live || live.departments.length>0;
  const availableBoards=BOARDS.filter(b=>!live || departmentsFor(b.id).some(d=>live.departments.includes(d.id)));
  const completionTask=modal?.type==="complete" ? state.tasks.find(task=>task.id===modal.id) : undefined;
  const completionItem=completionTask ? state.items.find(item=>item.id===completionTask.itemId) : undefined;
  const correctionTask=modal?.type==="correct-output" ? state.tasks.find(task=>task.id===modal.id) : undefined;
  const correctionItem=correctionTask ? state.items.find(item=>item.id===correctionTask.itemId) : undefined;
  const selectedTask=modal?.type==="detail" ? state.tasks.find(t=>t.id===modal.id) : undefined;
  const selectedTaskItem=selectedTask ? state.items.find(i=>i.id===selectedTask.itemId) : undefined;
  const selectedItem=modal?.type==="item-detail" ? state.items.find(i=>i.id===modal.id) : undefined;
  const quickRecipeSource = state.items.find(item => item.id === quickRecipeItem);
  const canonicalRecipe = quickRecipeSource && recipeList.find(recipe => quickRecipeSource.id === `recipe:${recipe.id}`);
  const quickRecipeView = quickRecipeSource && !quickRecipeSource.recipeId && canonicalRecipe
    ? { ...quickRecipeSource, recipeId: canonicalRecipe.id }
    : quickRecipeSource;
  async function connectRecipe(id:string,recipeId:string) {
    try { return await persist(linkRecipe(state,id,recipeId,recipeList),"Recept gekoppeld; eerdere taken blijven behouden."); }
    catch(e) { return (e as Error).message; }
  }
  async function updateItem(id:string,changes:Partial<Item>) {
    if (changes.name !== undefined) {
      const name = changes.name.trim();
      if (!name || name.length > 120) return "Vul een naam van maximaal 120 tekens in.";
      if (state.items.some(item=>item.id!==id && item.name.trim().toLocaleLowerCase("nl-NL")===name.toLocaleLowerCase("nl-NL"))) return "Deze naam bestaat al. Kies een andere naam.";
      changes = {...changes,name};
    }
    return persist({...state,items:state.items.map(i=>i.id===id?{...i,...changes,departmentUnconfirmed:false}:i)},"Onderdeel bijgewerkt.");
  }
  const departmentCount = visibleDepartments.length + (board === "patisserie" && department === "all" ? 1 : 0);
  const style = {
    "--task-title-size": period === "day" ? (department === "all" ? "18px" : "22px") : (department === "all" ? "13px" : "16px"),
    "--task-detail-size": period === "day" ? (department === "all" ? "12px" : "14px") : "11px",
    "--days": days.length,
    "--departments": departmentCount,
    "--day-columns": Math.min(departmentCount, 3),
    "--day-title-size": departmentCount === 1 ? "46px" : departmentCount === 2 ? "38px" : "30px",
    "--day-title-scale": departmentCount === 1 ? "2.4vw" : departmentCount === 2 ? "1.9vw" : "1.4vw",
    "--day-detail-size": departmentCount === 1 ? "22px" : departmentCount === 2 ? "20px" : "18px",
  } as CSSProperties;

  function dayHeaderWork(date:string) {
    const total=visibleDepartments.reduce((sum,dep)=>{
      const work=dailyWork.get(`${dep.id}:${date}`);
      if(work) {
        sum.scheduledLaborMinutes+=work.scheduledLaborMinutes;
        sum.scheduledMissingCount+=work.scheduledMissingCount;
        sum.doneLaborMinutes+=work.doneLaborMinutes;
        sum.doneMissingCount+=work.doneMissingCount;
      }
      return sum;
    },{scheduledLaborMinutes:0,scheduledMissingCount:0,doneLaborMinutes:0,doneMissingCount:0});
    const planned=`Gepland · ${workTotalLabel(total.scheduledLaborMinutes,total.scheduledMissingCount)} arbeidsuren voor alle productietaken. Gebaseerd op tijdsinschattingen en receptadvies.${total.scheduledMissingCount?` ${total.scheduledMissingCount} taken zonder tijdsinschatting.`:""}`;
    const actual=`Gewerkt · ${workTotalLabel(total.doneLaborMinutes,total.doneMissingCount)} arbeidsuren afgerond. Werktijd × aantal personen.${total.doneMissingCount?` ${total.doneMissingCount} taken zonder volledige tijdregistratie.`:""}`;
    return <div className={s.dayHeaderWork} role="group" aria-label={`Productieuren · ${dateLabel(date,true)}`}>
      <span title={planned} aria-label={planned}>{workTotalLabel(total.scheduledLaborMinutes,total.scheduledMissingCount)}</span>
      <span className={s.dayHoursDivider} aria-hidden="true">/</span>
      <span className={s.dayHoursActual} title={actual} aria-label={actual}><Icon name="check" size={11}/>{workTotalLabel(total.doneLaborMinutes,total.doneMissingCount)}</span>
    </div>;
  }
  function dayWork(departmentId:DepartmentId,date:string) {
    const total=dailyWork.get(`${departmentId}:${date}`);
    if(!total)return null;
    const actual=`Afgerond · ${workTotalLabel(total.doneLaborMinutes,total.doneMissingCount)} arbeidstijd. Personen × werktijd.${total.doneMissingCount?` ${total.doneMissingCount} taken zonder volledige tijdregistratie.`:""}`;
    const planned=`Nog gepland · ${workTotalLabel(total.plannedLaborMinutes,total.plannedMissingCount)} arbeidstijd. Richttijd of ingevoerde tijd voor één persoon, tenzij een team is gestart.${total.plannedMissingCount?` ${total.plannedMissingCount} taken zonder tijdsinschatting.`:""}`;
    return <div className={s.cellWorkTotals} role="group" aria-label={`Productieve uren · ${departmentName(departmentId)} · ${dateLabel(date,true)}`}>
      <span className={s.workDone} title={actual} aria-label={actual}><Icon name="check" size={13}/>{workTotalLabel(total.doneLaborMinutes,total.doneMissingCount)}</span>
      <span className={s.workPlanned} title={planned} aria-label={planned}><Icon name="clock" size={13}/>{workTotalLabel(total.plannedLaborMinutes,total.plannedMissingCount)}</span>
    </div>;
  }
  function completionBadge(task:Task,name:string,onOpen:()=>void) {
    const completed=task.status==="done"?taskWorkSummary(state,task):undefined;
    const completionLabel=completed&&!completed.fromStock?`Afronding ${name} · ${completed.crewSize===undefined?"aantal personen niet geregistreerd":`${completed.crewSize} ${completed.crewSize===1?"persoon":"personen"}`} · ${completed.minutes===undefined?"tijd niet geregistreerd":`${quantity(completed.minutes)} minuten`}`:undefined;
    return completed&&completionLabel&&<button type="button" className={s.taskWorkBadge} title={completionLabel} aria-label={completionLabel} onClick={onOpen}><Icon name="users" size={12}/><span>{completed.crewSize??"—"}</span><Icon name="clock" size={12}/><span>{completed.minutes===undefined?"—":workDuration(completed.minutes)}</span></button>;
  }
  async function combineBatches(ids:string[]) {
    try {
      const next=combineMaterialTasks(state,recipeList,ids);
      return await persist(next,"Batches gebundeld.",undefined,undefined,{request:{url:"/api/productie/plan",body:{action:"combine",taskIds:ids,recipeRevision:live?.recipeRevision}}});
    } catch(error) { return (error as Error).message; }
  }
  function newTaskCard(task: Task, cluster?: RecipeTaskCluster) {
    const item = state.items.find(row => row.id === task.itemId)!;
    const issues = taskIssues(task, state.tasks, state.items);
    if (recipeUpdates.has(task.id)) issues.push("Recept gewijzigd · controleer de planning.");
    const links = taskRecipeLinks.get(task.id) || [];
    const cardTitle = cluster?.name === item.name ? task.operation : item.name;
    const preparation = preparationDates.get(task.id) || [];
    const timer = task.status !== "done" ? state.productionWork?.timers?.[task.id] : undefined;
    const displayQuantity = task.status === "done" ? task.completedQuantity ?? task.quantity : task.quantity;
    const canPreviewCompletion = live?.readOnlyPreview;
    const completionDisabled = saving || !!task.stockFulfillmentId || (!canManage && !canPreviewCompletion);

    return <article
      key={task.id}
      data-task-id={task.id}
      data-task-sort-id={task.id}
      data-task-department={task.departmentId}
      data-task-drag-kind="production"
      className={`${n.card} ${n[task.status]} ${modal?.type === "detail" && modal.id === task.id ? n.selected : ""}`}
      draggable={canManage && !saving && task.status !== "done"}
      onDragStart={event => {
        event.dataTransfer.setData("text/plain", task.id);
        setDragged(task.id);
      }}
      onDragEnd={() => setDragged(null)}
    >
      <div className={n.checkColumn}>
        <button
          type="button"
          disabled={completionDisabled}
          className={n.check}
          aria-label={`${task.status === "done" ? "Productie corrigeren" : "Afronden"}: ${item.name}`}
          aria-pressed={task.status === "done"}
          onClick={() => task.status === "done" ? setModal({ type: "correct-output", id: task.id }) : changeStatus(task.id, "done")}
        >
          {task.status === "done" ? <Icon name="check" size={14} />
            : task.status === "active" ? <Icon name="play" size={12} /> : null}
        </button>
        <span className={n.quantity} title={`${task.status === "done" ? "Gemaakt" : "Gepland"} · ${displayQuantity.toLocaleString("nl-NL", { maximumFractionDigits: 2 })} ${productionUnit(item)}`}>
          <span>{quantity(displayQuantity)}</span><small>{productionUnit(item)}</small>
        </span>
        {(task.productionStage || productionRoute(item, task)?.steps.includes(task.operation)) && <small className={n.bakeryOperation}>{task.operation}</small>}
      </div>
      <button type="button" className={n.openTask} aria-label={`Open ${item.name} · ${task.operation}`} onClick={() => setModal({ type: "detail", id: task.id })}>
        <strong data-fit-text>{cardTitle.split(/\s+/).map((word, i) => <Fragment key={i}>{i > 0 ? " " : null}<span data-fit-word>{word}</span></Fragment>)}</strong>
      </button>
      {preparation.length > 0 && task.status !== "done" && <button type="button" className={n.preparation} aria-label={`Voorbereiding ${item.name} · ${preparation.map(date => dateLabel(date, true)).join(" · ")}`} onClick={() => setModal({ type: "detail", id: task.id })}>
        <Icon name="warning" size={12}/><span>Voorbereiden {dateLabel(preparation[0], true)}{preparation.length > 1 ? ` +${preparation.length - 1}` : ""}</span>
      </button>}
      {!!issues.length && task.status !== "done" &&
        <span className={n.warning} title={issues.join(" ")} aria-label={issues.join(" ")}><Icon name="warning" size={15} /></span>}
      {canManage && task.status !== "done" &&
        <button type="button" data-task-drag-handle draggable={false} className={n.drag} disabled={saving}
          aria-label={`Versleep ${item.name}`} {...touchDrag.getHandleProps(task.id)}><Icon name="move" size={14} /></button>}
      {!cluster && links.length > 0 && <div className={n.recipeLinks}>
        {links.length === 1
          ? <button type="button" className={`${n.recipeLink} ${n[`recipeTone${links[0].tone}`]}`}
              title={`Hele recept · ${links[0].name}`} aria-label={`Hele recept openen: ${links[0].name}`}
              onClick={() => setModal({ type: "detail", id: links[0].rootId })}>
              <span className={n.recipeLinkIcon}><Icon name="link" size={12} /></span>
            </button>
          : <details className={n.sharedRecipeLinks}>
              <summary className={`${n.recipeLink} ${n[`recipeTone${links[0].tone}`]}`}
                title={links.map(link => link.name).join(" · ")} aria-label={`${links.length} gekoppelde recepten bekijken`}>
                <span className={n.recipeLinkIcon}><Icon name="link" size={12} /></span><small>{links.length}</small>
              </summary>
              <div className={n.recipeLinkMenu}>
                {links.map(link => <button key={link.rootId} type="button" className={n[`recipeTone${link.tone}`]}
                  aria-label={`Hele recept openen: ${link.name}`}
                  onClick={event => {
                    event.currentTarget.closest("details")?.removeAttribute("open");
                    setModal({ type: "detail", id: link.rootId });
                  }}>
                  <span className={n.recipeLinkIcon}><Icon name="link" size={12} /></span>{link.name}
                </button>)}
              </div>
            </details>}
      </div>}
      {(timer || task.status !== "planned" || task.stockFulfillmentId) && <div className={n.cardMeta}>
        {(task.status === "active" || task.status === "blocked" || task.stockFulfillmentId) &&
          <span className={n.taskStatus}>{task.stockFulfillmentId ? "Uit voorraad" : STATUS_LABELS[task.status]}</span>}
        {timer && <WorkClock state={state} taskId={task.id} />}
        {completionBadge(task, item.name, () => setModal({ type: "detail", id: task.id }))}
      </div>}
    </article>;
  }
  function clusteredTaskCards(tasks: Task[]) {
    if (!newLayout) return recipeTaskClusters(tasks, taskRecipeLinks).flatMap(cluster => cluster.tasks).map(taskCard);
    return recipeDayClusters(tasks, state.tasks, taskRecipeLinks).map(cluster => {
      if (!cluster.links.length) return <Fragment key={cluster.key}>{cluster.tasks.map(task => newTaskCard(task))}</Fragment>;
      const shared = cluster.links.length > 1;
      const all = [...cluster.tasks, ...cluster.preparations];
      const selected = modal?.type === "detail" && (all.some(task => task.id === modal.id) || modal.preparationDate === all[0]?.date && cluster.links.some(link => link.rootId === modal.id));
      const doneParts = cluster.preparations.filter(task => task.status === "done").length;
      const activeParts = cluster.preparations.some(task => task.status === "active");
      const preparationName = shared ? `Gedeeld · ${cluster.links.length} recepten` : cluster.name;
      const rootDates = [...new Set(cluster.links.map(link => state.tasks.find(task => task.id === link.rootId)?.date).filter((date): date is string => !!date))].sort();
      const date = cluster.preparations[0]?.date;
      const movableParts = cluster.preparations.filter(task => task.status !== "done");
      const dragId = `preparation:${JSON.stringify(movableParts.map(task => task.id))}`;
      return <section key={cluster.key} className={`${n.recipeCluster} ${n[`recipeTone${cluster.links[0].tone}`]} ${shared ? n.sharedCluster : ""}`} data-selected={selected || undefined} aria-label={shared ? `Gedeeld voor ${cluster.links.map(link => link.name).join(", ")}` : cluster.name}>
        {cluster.tasks.length > 0 && <>
          <button type="button" className={n.clusterHeading} title={cluster.links.map(link => link.name).join(" · ")} aria-label={shared ? `Bekijk ${cluster.links.length} recepten voor deze gezamenlijke batch` : `Open recept ${cluster.name}`} onClick={() => setModal({type:"detail",id:shared ? cluster.tasks[0].id : cluster.links[0].rootId})}>
            <Icon name="link" size={12}/><span>{shared ? `Gedeeld · ${cluster.links.length} recepten` : cluster.name}</span>
          </button>
          {cluster.tasks.map(task => newTaskCard(task, cluster))}
        </>}
        {cluster.preparations.length > 0 && <><article className={`${n.preparationBundle} ${doneParts === cluster.preparations.length ? n.done : activeParts ? n.active : ""}`}
          data-task-id={dragId} data-task-sort-id={cluster.preparations[0].id} data-task-department={cluster.preparations[0].departmentId} data-task-drag-kind="production"
          data-preparation-ids={cluster.preparations.map(task => task.id).join(" ")} data-preparation-date={date}
          draggable={canManage && !saving && movableParts.length > 0}
          onDragStart={event => { event.dataTransfer.setData("text/plain", dragId); setDragged(dragId); }} onDragEnd={() => setDragged(null)}>
          <button type="button" className={n.preparationOpen}
            aria-label={`Voorbereiden ${shared ? `gedeeld voor ${cluster.links.map(link => link.name).join(", ")}` : cluster.name} · ${dateLabel(date!, true)}`}
            onClick={() => setModal({type:"detail",id:shared ? cluster.preparations[0].id : cluster.links[0].rootId,...(!shared ? {preparationDate:date} : {})})}>
            <Icon name={doneParts === cluster.preparations.length ? "check" : activeParts ? "play" : "warning"} size={13}/>
            <span><strong>{preparationName}</strong><small>{doneParts}/{cluster.preparations.length} klaar{!shared && rootDates.length && rootDates[0] !== date ? ` · voor ${dateLabel(rootDates[0])}` : ""}</small></span>
            <Icon name="chevron" size={13}/>
          </button>
          {canManage && movableParts.length > 0 && <button type="button" className={n.preparationDrag} data-task-drag-handle draggable={false}
            aria-label={`Versleep voorbereiding ${preparationName}`} title="Versleep de openstaande voorbereiding" disabled={saving} {...touchDrag.getHandleProps(dragId)}><Icon name="move" size={14}/></button>}
        </article>{cluster.preparations.map(task => newTaskCard(task))}</>}
      </section>;
    });
  }

  function taskCard(task: Task) {
    if(newLayout)return newTaskCard(task);
    const item = state.items.find(i => i.id === task.itemId)!;
    const group = taskGroups.get(task.id);
    const displayQuantity = task.status === "done" ? task.completedQuantity ?? task.quantity : task.quantity;
    const issues = taskIssues(task, state.tasks,state.items);
    if(recipeUpdates.has(task.id))issues.push("Recept gewijzigd · controleer de planning.");
    const warningOnly=issues.length>0&&!task.stockFulfillmentId&&task.status!=="active"&&task.status!=="blocked";
    const showStatus=!!task.stockFulfillmentId||task.status==="active"||task.status==="blocked"||issues.length>0;
    const finishing=preparationRoots.has(task.id);
    const step=finishing&&!productionRoute(item,task)&&item.kind==="product"&&/^(Maken|Produceren|Decoreren \/ afmaken|Afmaken)$/i.test(task.operation)?"Afwerken":task.operation;
    const displayName=finishing?`${item.name} · ${step.toLocaleLowerCase("nl-NL")}`:item.name;
    return <article key={task.id} data-task-id={task.id} data-task-sort-id={task.id} data-task-department={task.departmentId} data-task-drag-kind="production" data-task-saving={movingTask===task.id||undefined} className={`${s.taskCard} ${s[`task_${task.status}`]}`} draggable={canManage && !saving && task.status !== "done"} onDragStart={e => { e.dataTransfer.setData("text/plain", task.id); e.dataTransfer.effectAllowed = "move"; setDragged(task.id); }} onDragEnd={() => setDragged(null)}>
      {canManage&&task.status!=="done"&&<button type="button" data-task-drag-handle draggable={false} disabled={saving} className={s.taskDragHandle} aria-label={`Versleep ${item.name}`} title="Sleep naar een andere dag of afdeling" {...touchDrag.getHandleProps(task.id)} onClick={event=>{touchDrag.getHandleProps(task.id).onClick(event);if(!event.defaultPrevented)setModal({type:"detail",id:task.id});}}><Icon name="move" size={16}/></button>}
      <div className={s.taskControls}>
        <button disabled={!canManage || saving || !!task.stockFulfillmentId} className={s.taskCheck} aria-label={`${task.stockFulfillmentId ? "Uit voorraad" : task.status === "done" ? "Aantal corrigeren" : "Afronden"}: ${item.name} · ${task.operation}`} aria-pressed={task.status === "done"} onClick={() => task.status === "done" ? setModal({ type: "correct-output", id: task.id }) : changeStatus(task.id, "done")}>{task.status === "done" ? <Icon name="check" size={12} /> : task.status === "active" ? <Icon name="play" size={12} /> : null}</button>
        <span className={s.taskQuantity} aria-label={`${quantity(displayQuantity)} ${productionUnit(item)}`}><b data-fit-text><span data-fit-word>{quantity(displayQuantity)}</span></b><span>{productionUnit(item)}</span></span>
      </div>
      <div className={s.taskBody}>
        <button className={s.taskOpen} onClick={()=>setModal({type:"detail",id:task.id})} aria-label={`Open ${quantity(task.quantity)} ${productionUnit(item)} ${item.name} · ${task.operation}`}>
          <strong data-fit-text>{displayName.split(/\s+/).map((word,i)=><Fragment key={i}>{i>0?" ":null}<span data-fit-word>{word}</span></Fragment>)}</strong>
        </button>
        <div className={s.taskMeta}>
          {(task.productionStage || productionRoute(item, task)?.steps.includes(task.operation)) && <small className={s.bakeryOperation}>{task.operation}</small>}
          {showStatus&&<button type="button" className={s.taskStep} aria-label={`Stap ${step} openen: ${item.name}`} onClick={()=>setModal({type:"detail",id:task.id})}>
            <small data-warning-only={warningOnly||undefined}>{task.stockFulfillmentId&&"Uit voorraad"}{task.status==="active"&&<><WorkClock state={state} taskId={task.id}/>{!state.productionWork?.timers?.[task.id]&&"Bezig"}</>}{task.status==="blocked"&&"Controleren"}{issues.length>0&&<span className={s.taskWarning} title={issues.join(" ")}><Icon name="warning" size={12}/></span>}</small>
          </button>}
          {completionBadge(task,item.name,()=>setModal({type:"detail",id:task.id}))}
          {group&&<button type="button" className={`${s.recipeGroup} ${s[`recipeGroupTone${group.tone}`]}`} title={`Hoort bij ${group.name}`} aria-label={`${group.label} · Hoort bij ${group.name}`} onClick={()=>setModal({type:"detail",id:group.rootId})}><Icon name="link" size={11}/>{task.generatedFor?"Voor":"Recept"} {group.name}</button>}
        </div>
      </div>
      {item.kind!=="activity"&&!item.recipeId&&<div className={s.recipeNudge}><button title="Recept aanvullen" aria-label={`Recept aanvullen: ${item.name}`} type="button" disabled={saving||!!live&&!live.departments.includes(item.departmentId)} onClick={()=>{setQuickRecipeTask(task.id);setQuickRecipeItem(item.id);}}><Icon name="warning" size={16}/></button></div>}
    </article>;
  }

  const navigation=<ProductionNavigation active={view} boards={availableBoards} canManage={canManage} canManageData={canManageData} canBakery={canBakery} demo={demo} activeBoard={board} onNavigate={navigate} onBoard={id=>{navigate("planning");chooseBoard(id);}} onCollapse={view==="planning"?()=>setMenuCollapsed(true):undefined}/>;

  const planningMenu=<><button type="button" className={s.menuToggle} aria-label={menuCollapsed?"Menu openen":"Menu sluiten"} aria-expanded={!menuCollapsed} aria-controls="production-navigation" onClick={()=>setMenuCollapsed(!menuCollapsed)}><Icon name="menu" size={22}/></button><h1 className={s.srOnly}>{period==="day"?"Dagplanning":"Weekplanning"} · STRAK gepland</h1></>;
  const planningViews=<div className={s.screenActions}><label className={n.layoutChoice}><span className={s.srOnly}>Planningsversie</span><select aria-label="Planningsversie" value={layout} disabled={saving} onChange={event=>{setLayout(event.target.value as "current"|"new");setModal(null);setSearchOpen(false);setQuery("");}}><option value="current">Vorige planning</option><option value="new">Nieuwe planning{demo || live?.readOnlyPreview ? " (preview)" : ""}</option></select></label><div className={s.periodToggle} role="group" aria-label="Weergave"><button type="button" aria-label="Per week" aria-pressed={period==="week"} disabled={saving} onClick={()=>choosePeriod("week")}>Week</button><button type="button" aria-label="Per dag" aria-pressed={period==="day"} disabled={saving} onClick={()=>choosePeriod("day")}>Dag</button></div>{live?.screenAccount && (
            <button
              type="button"
              className={`${s.secondaryButton} ${s.keyboardToggle}`}
              aria-label="Fysiek toetsenbord"
              aria-pressed={physicalKeyboard}
              title={`Fysiek toetsenbord ${physicalKeyboard ? "aan" : "uit"} · alleen dit apparaat`}
              onClick={() => setPhysicalKeyboard(!physicalKeyboard)}
            >
              <Icon name="keyboard" size={22} />
              {physicalKeyboard && <span className={s.keyboardCheck}><Icon name="check" size={10} /></span>}
            </button>
          )}<button className={s.secondaryButton} aria-label="Volledig scherm" title="Volledig scherm" aria-pressed={isFullscreen} onClick={()=>void fullscreen()}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5"/></svg></button>{canManage&&<button className={s.primaryButton} aria-label="Inplannen" title="Productie inplannen" onClick={()=>setModal({type:"task",date:day,departmentId:department!=="all"?department:undefined})}><Icon name="plus" size={17}/><span>Inplannen</span></button>}</div>;
  const currentPeriodLabel = period === "day" ? "Vandaag" : demo ? "Voorbeeldweek" : "Deze week";
  const currentPeriodSelected = period === "day" ? day === today : week === (demo ? DEMO_WEEK : mondayOf(today));
  const planningFilters = <section className={s.plannerToolbar} aria-label="Week en filters">
    <div className={s.weekPicker}>
      <button aria-label={period === "day" ? "Vorige dag" : "Vorige week"} onClick={() => shiftPeriod(-1)} className={s.previous}><Icon name="chevron" size={16}/></button>
      <div>
        <strong>{period === "day" ? dateLabel(day, true) : `Week ${weekNumber(week)}`}</strong>
        <span title={weekLabel(week)}>{period === "day" ? `Week ${weekNumber(week)}${newLayout ? "" : ` · ${day.slice(0, 4)}`}` : weekLabel(week, newLayout)}</span>
      </div>
      <button aria-label={period === "day" ? "Volgende dag" : "Volgende week"} onClick={() => shiftPeriod(1)}><Icon name="chevron" size={16}/></button>
      <button className={s.thisWeek} data-current-period={currentPeriodSelected} aria-label={currentPeriodLabel} title={currentPeriodLabel} onClick={() => { setWeek(demo ? DEMO_WEEK : mondayOf(today)); setDay(today); }}>
        {newLayout ? <Icon name="arrow" size={14}/> : currentPeriodLabel}
      </button>
    </div>
    <div className={`${s.plannerFilters} ${showFilters ? s.filtersExpanded : ""}`}>
      <label><span className={s.srOnly}>Planning</span><select value={board} onChange={event => chooseBoard(event.target.value as BoardId)}>{availableBoards.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
      {!newLayout && <button className={s.mobileFilterToggle} aria-label="Toon of verberg filters" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}><Icon name="settings" size={16}/></button>}
      <label className={s.extraFilter}><span className={s.srOnly}>Afdeling</span><select value={department} onChange={event => setDepartment(event.target.value as DepartmentId | "all")}><option value="all">Alle afdelingen</option>{boardDepartments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
      {!newLayout && <>
        <label className={s.extraFilter}><span className={s.srOnly}>Taakstatus</span><select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option value="all">Alle taken</option><option value="open">Nog te doen</option><option value="active">Bezig</option><option value="attention">Aandacht nodig</option><option value="done">Afgerond</option></select></label>
        <button className={s.textSize} title="Tekstgrootte" aria-label="Tekstgrootte" onClick={() => setLargeText(!largeText)} aria-pressed={largeText}>A<span>A</span></button>
      </>}
    </div>
          <div className={s.plannerMeta}>{updatePending&&<span role="status" className={s.updatePending} title="Werk de app bij op de startpagina. In volledig scherm gebeurt dit na een minuut rust.">Nieuwe versie klaar</span>}<span className={s.weekProgress} title={`${done} van ${weekTasks.length} taken klaar`}>{done}/{weekTasks.length} klaar</span>{newLayout && <button type="button" className={n.searchToggle} aria-label="Zoek in planning" title={query ? `Zoeken: ${query}` : "Zoek product"} aria-haspopup="dialog" aria-expanded={searchOpen} data-active={!!query || undefined} onClick={() => setSearchOpen(true)}><Icon name="search" size={17}/></button>}<button title={`${attention.length} aandachtspunt${attention.length===1?"":"en"}`} aria-label={`${attention.length} aandachtspunt${attention.length===1?"":"en"}`} onClick={()=>setModal({type:"attention"})} className={attention.length?s.attentionButton:s.quietButton}><Icon name="warning" size={14}/>{attention.length}</button>
            <details className={s.syncDetails}><summary aria-label="Opslag en verversen" title={live?.readOnlyPreview?"Lokale test · herladen herstelt de bron":demo?"Voorbeeldgegevens · alleen lokaal opgeslagen":saving?"Opslaan…":"Opgeslagen"}><Icon name={storageError?"warning":saving?"refresh":"check"} size={14}/><span role="status" className={!saving&&!storageError?s.srOnly:undefined}>{live?.readOnlyPreview?"Lokale test":demo?(storageError?"Opslagfout":"Lokaal opgeslagen"):saving?"Opslaan…":"Opgeslagen"}</span></summary><div>{live?.readOnlyPreview?<p>Lokale test · wijzigingen vervallen bij herladen.</p>:demo?<><p>{storageError?"Bewaren niet mogelijk · wijzigingen vervallen bij herladen":"Voorbeeldgegevens · wijzigingen blijven alleen in deze browser"}</p><button onClick={()=>setModal({type:"reset"})}>Herstel voorbeeld</button></>:<><p>Opgeslagen in Supabase{syncedAt?` · bijgewerkt ${new Intl.DateTimeFormat("nl-NL",{timeZone:"Europe/Amsterdam",hour:"2-digit",minute:"2-digit"}).format(new Date(syncedAt))}`:""}</p><button disabled={saving} onClick={()=>void onRefresh?.()}>Verversen</button></>}</div></details>
          </div>
        </section>;
  const previewNotice=live?.readOnlyPreview?<small className={n.previewNotice} title={`Actuele bron · bijgewerkt ${new Date(live!.updatedAt).toLocaleString("nl-NL",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",timeZone:"Europe/Amsterdam"})}. Verzoeken inplannen is een lokale test. Herladen herstelt de bron.`}>Lokale test</small>:null;

  return <WorkspaceContext.Provider value={{demo,recipes:recipeList,canManage,saving}}><div ref={frameRef}><div ref={workspaceRef} className={`${s.root} ${view==="planning"?s.worksheetRoot:""} ${period==="day"?s.dayView:""} ${view==="planning" ? s.readablePlanning : ""} ${newLayout&&view==="planning"?s.newPlanning:""} ${newLayout&&period==="day"?n.day:""} ${!newLayout&&largeText ? s.largeText : ""}`} style={style} data-production-preview={demo || undefined} data-planning-period={period} data-planning-focus={department === "all" ? "all" : "department"} data-bakery-screen={view==="planning"&&live?.screenAccount||undefined} data-fullscreen={view==="planning"&&isFullscreen||undefined} aria-busy={saving}>
    {view!=="planning"?navigation:!menuCollapsed&&<div id="production-navigation">
      <OperationalDialog className={s.planningNavigation} labelledBy="production-menu-heading" busy={false} closeOnBackdrop focusPanel onClose={()=>setMenuCollapsed(true)}>
        <h2 id="production-menu-heading" className={s.srOnly}>Menu</h2>
        {navigation}
      </OperationalDialog>
    </div>}

    {searchOpen && <OperationalDialog className={n.searchDialog} labelledBy="planning-search-title" busy={false} closeOnBackdrop onClose={() => setSearchOpen(false)}>
      <header><h2 id="planning-search-title">Zoek product</h2><button type="button" aria-label="Zoeken sluiten" onClick={() => setSearchOpen(false)}><Icon name="close" size={18}/></button></header>
      <label className={n.search}><Icon name="search" size={18}/><input autoFocus type="search" aria-label="Zoek product" placeholder="Naam of onderdeel…" value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === "Enter") setSearchOpen(false); }}/></label>
      {query && <button type="button" className={n.clearSearch} onClick={() => setQuery("")}>Zoekfilter wissen</button>}
    </OperationalDialog>}

    <main className={s.main} data-production-content={view!=="planning"?"":undefined}><div className={s.fitCanvas}>
      {view!=="planning" && <><div className={s.previewBar}><span><i />{demo ? "Preview · voorbeeldgegevens" : "STRAK gepland · gedeelde werkversie"}</span><span>{demo ? (storageError ? "Bewaren niet mogelijk · wijzigingen vervallen bij herladen" : "Wijzigingen blijven alleen in deze browser") : saving ? "Bezig met opslaan…" : `Opgeslagen in Supabase · bijgewerkt ${syncedAt ? new Intl.DateTimeFormat("nl-NL",{timeZone:"Europe/Amsterdam",hour:"2-digit",minute:"2-digit"}).format(new Date(syncedAt)) : ""}`}</span>{demo ? <button onClick={() => setModal({ type: "reset" })}>Herstel voorbeeld</button> : <button disabled={saving} onClick={()=>void onRefresh?.()}>Verversen</button>}</div>
      <header className={s.header}><div className={s.heading}><h1>{NAV.find(n => n.id === view)?.label || "Instellingen"}</h1></div>
        <div className={s.headerActions}>{view === "recipes" && referenceView === "thicknesses" && !live?.readOnlyPreview && <button className={s.primaryButton} onClick={()=>setThicknessAdd(value=>value+1)}><Icon name="plus" />Uitroldikte toevoegen</button>}{view === "recipes" && referenceView === "recipes" && !demo && !live?.readOnlyPreview && <Link className={s.primaryButton} href="/bakkerij/productie/recepten/nieuw"><Icon name="plus" />Nieuw recept</Link>}{(view === "catalog" || view === "recipes" && referenceView === "recipes") && canManage && <button className={view === "recipes" ? s.secondaryButton : s.primaryButton} onClick={() => setModal({ type: "item" })}><Icon name="plus" />Los onderdeel toevoegen</button>}</div>
      </header></>}

      <ProductionMobileNavigation active={view} canManage={canManage} canManageData={canManageData} canBakery={canBakery} demo={demo} onNavigate={navigate} />

      {view === "planning" ? <>
        <header className={s.planningActions} aria-label="Planningacties">
          {planningMenu}
          <ProductionStaffing compact week={week} canManage={canManage} demo={demo} onSettingsSaved={onRefresh}/>
          {newLayout&&planningFilters}
          {planningViews}
          {newLayout&&previewNotice}
        </header>
        {!newLayout&&<>{previewNotice}{planningFilters}</>}
        {board==="chocolade"&&<DecorationChecks state={state} recipes={recipeList} week={week} end={end} canCheck={!live?.readOnlyPreview&&(!live||live.departments.includes("chocolade"))} busy={saving} onCommand={checkDecoration}/>}
        <div className={s.mobileDays} role="group" aria-label="Kies dag">{days.map(d => <button key={d} data-task-date={d} data-today={d===today || undefined} aria-pressed={day === d} onClick={() => setDay(d)}>{dateLabel(d)}</button>)}</div>
        <div className={s.mobileRhythm}><DayRhythm board={board} date={day}/></div>
        <div className={s.plannerWithRequests}><div className={s.plannerBoardColumn}>
        <section className={s.board} aria-label={period==="day"?"Dagbord":"Weekbord"}>
          <div className={s.boardHeader}><div className={s.departmentColumn}/>{days.map(d => <div key={d} className={`${s.dayHeading} ${d === today ? s.today : ""}`} aria-current={d === today ? "date" : undefined} title={d === today ? "Vandaag" : undefined}><div className={s.dayHeaderContent}><strong>{dateLabel(d)}</strong>{dayHeaderWork(d)}</div>{newLayout && canManage && <button type="button" className={s.dayAdd} disabled={saving} aria-label={`Productie toevoegen · ${dateLabel(d, true)}`} title={`Productie toevoegen · ${dateLabel(d, true)}`} onClick={() => setModal({type:"task",date:d,departmentId:department!=="all"?department:undefined,fromCell:true})}><Icon name="plus" size={14}/></button>}<DayRhythm board={board} date={d}/></div>)}</div>
          {!demo && !live?.readOnlyPreview && department === "all" && (board === "patisserie" || board === "chocolade") && <LetterProductionWeekLane days={days} day={day} today={today}/>}
          {visibleDepartments.map(dep => {
            if(dep.id==="bruidstaarten"&&!live?.readOnlyPreview)return <WeddingWeekLane heading={newLayout ? departmentBadge("bruidstaarten") : undefined} renderTaskWork={completionBadge} renderDayWork={date=>dayWork("bruidstaarten",date)} dragFrameRef={frameRef} onDragChange={setDragged} key={dep.id} week={week} days={days} day={day} today={today} state={state} canManage={canManage} saving={saving} demo={demo} statusFilter={effectiveStatusFilter} Dialog={ModalFrame} onUpdate={updateWedding}/>;
            const tasks = filtered.filter(t => t.departmentId === dep.id);
            const total = tasks.reduce((sum, t) => sum + (t.minutes || 0), 0);
            return <div className={`${s.departmentRow} ${s[`tone_${dep.tone}`]}`} data-department={dep.id} data-empty={newLayout&&!tasks.length||undefined} data-collapsed={newLayout&&collapsed.includes(dep.id)||undefined} key={dep.id}>
              <div className={s.departmentLabel} title={`${dep.name} · ${tasks.filter(t=>t.status==="done").length}/${tasks.length} klaar · ${durationLabel(total)} gepland`}><span className={s.departmentMark} />{newLayout?<h2><button type="button" className={n.groupToggle} title={dep.name} aria-label={dep.name} aria-expanded={!collapsed.includes(dep.id)} onClick={()=>setCollapsed(current=>current.includes(dep.id)?current.filter(id=>id!==dep.id):[...current,dep.id])}>{departmentBadge(dep.id)}</button></h2>:<h2>{dep.name}</h2>}<span>{tasks.filter(t => t.status === "done").length}/{tasks.length} klaar</span><small><Icon name="clock" size={12} />{durationLabel(total)} gepland</small>{newLayout && canManage && <button type="button" className={s.categoryAdd} disabled={saving} aria-label={`Productie toevoegen · ${dep.name}`} title={`Productie toevoegen · ${dep.name}`} onClick={() => setModal({type:"task",date:day,departmentId:dep.id})}><Icon name="plus" size={14}/></button>}</div>
              {days.map(d => <div key={d} data-task-date={d} data-task-department={dep.id} data-task-drag-kind="production" className={`${s.dayCell} ${d === day ? s.mobileSelectedDay : ""} ${d === today ? s.todayCell : ""} ${dragged ? s.dropTarget : ""}`} onDragOver={e => { if (canManage && !saving && dragged) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; } }} onDrop={e => { e.preventDefault(); if (canManage && !saving && dragged) move(dragged, d, dep.id, taskDropBefore(e.currentTarget,e.clientY,frameRef.current?.querySelector<HTMLElement>(`[data-task-id="${CSS.escape(dragged)}"]`)||null)); }} aria-label={`${dep.name} · ${dateLabel(d, true)}`}>
                {clusteredTaskCards(tasks.filter(t => t.date === d))}
                {!newLayout && <div className={s.dayCellFooter}>{dayWork(dep.id,d)}{canManage && <button className={s.cellAdd} disabled={saving} aria-label={`Taak toevoegen · ${dep.name} · ${dateLabel(d, true)}`} onClick={() => setModal({ type: "task", date: d, departmentId: dep.id, fromCell: true })}><Icon name="plus" size={14} /><span>Toevoegen</span></button>}</div>}
                {menuCollapsed && !canManage && !tasks.some(t => t.date === d) && <span className={s.emptyCell}>—</span>}
              </div>)}
            </div>;
          })}
          {board==="patisserie" && department==="all" && <CleaningWeekLane categoryActionsOnly={newLayout} heading={newLayout ? departmentBadge("cleaning") : undefined} dragFrameRef={frameRef} onDragChange={setDragged} days={days} day={day} today={today} rows={state.cleaning || []} canManage={canManage} canCheck={!live?.readOnlyPreview && (!live || live.departments.some(id=>departmentsFor("patisserie").some(d=>d.id===id)))} saving={saving} statusFilter={effectiveStatusFilter} selected={modal?.type==="cleaning"?modal:null} Dialog={ModalFrame} onOpen={selection=>setModal(selection?{type:"cleaning",...selection}:null)} onCommand={clean}/>}
        </section>
        {period==="week" && !weekend && (weekTasks.some(t => t.date === end) || (board==="patisserie" && state.cleaning?.some(d=>d.date===end))) && <footer className={s.boardFooter}><button onClick={() => setWeekend(true)}>Zondag heeft taken · toon zondag</button></footer>}
        </div><aside className={s.planningRail}>{newLayout&&selectedTask&&modal?.type==="detail"&&!modal.advanced?<PlanningInspector key={`${selectedTask.id}:${modal.preparationDate || ""}`} preparationDate={modal.preparationDate} state={state} recipes={recipeList} task={selectedTask} revision={live?.revision || 0} live={!demo} canManage={canManage} busy={saving} onClose={()=>setModal(null)} onWork={work} onComplete={id=>changeStatus(id,"done")} onCorrect={id=>setModal({type:"correct-output",id})} onAdvanced={id=>setModal({type:"detail",id,advanced:true})} onRecipe={(id,taskId)=>{setQuickRecipeTask(taskId);setQuickRecipeItem(id);}} onNext={id=>{const task=state.tasks.find(row=>row.id===id)!;setModal({type:"task",date:task.date,departmentId:task.departmentId,itemId:task.itemId,priorId:id});}} onCombine={combineBatches} onMove={move} onReturn={returnToRequests}/>:<>{canBakery && <ProductionWeekOffer key={offerWeek} offers={live?.weeklyOffers} week={offerWeek} paused={!!modal || !!quickRecipeItem} onOpen={(selectedWeek, offer) => setModal({type:"offer",week:selectedWeek,imageUrl:offer.imageUrl,label:offer.label})} onManage={canManageData ? selectedWeek => setModal({type:"offer-manage",week:selectedWeek}) : undefined}/>}<ProductionRequests compact board={board} week={week} today={today} selectedDay={day} selectedDepartment={department!=="all"?department:undefined} onPlanned={onRefresh} preview={demo||live?.readOnlyPreview?{state,readOnly:live?.readOnlyPreview,canPlan:newLayout,onCommand:previewRequest}:undefined}/></>}</aside></div>
      </> : view === "catalog" ? <>
        <div className={s.sectionIntro}><p>Alles wat je maakt, ook zonder uitgewerkt recept.</p><span>{state.items.filter(i=>i.kind==="product").length} eindproducten · {state.items.filter(i=>i.kind==="component").length} halffabricaten</span></div>
        <div className={s.listToolbar}><Search value={query} onChange={setQuery} placeholder="Zoek op naam of artikelnummer…" /><select aria-label="Type onderdeel" value={kindFilter} onChange={e => setKindFilter(e.target.value)}><option value="all">Alle typen</option><option value="product">Eindproducten</option><option value="component">Halffabricaten</option><option value="activity">Werkzaamheden</option></select><DepartmentSelect value={department} onChange={setDepartment} /></div>
        <div className={s.catalogList}><div className={s.listHeader}><span>Eindproduct / halffabricaat</span><span>Afdeling</span><span>Recept</span><span /></div>{catalog.map(item => <div className={s.catalogRow} key={item.id}><button className={s.itemName} onClick={() => setModal({ type: "item-detail", id: item.id })}><span className={`${s.itemGlyph} ${s[`tone_${DEPARTMENTS.find(d => d.id === item.departmentId)!.tone}`]}`}><Icon name={item.kind === "activity" ? "clock" : item.kind === "component" ? "box" : "book"} /></span><span><strong>{item.name}</strong><small><span className={`${s.typeBadge} ${item.kind==="component"?s.halfBadge:s.finalBadge}`}>{KIND_LABELS[item.kind]}</span> · {productionUnit(item)}{item.productionBlocked && " · Recept controleren"}{item.articleNumber && ` · ${item.articleNumber}`}</small></span></button><span className={s.catalogDepartment}>{item.departmentUnconfirmed ? "Afdeling controleren" : departmentName(item.departmentId)}</span><span className={item.recipeId ? s.recipeLinked : s.recipeMissing}>{item.recipeId ? <><Icon name="link" size={13} />Gekoppeld</> : item.kind==="activity"?"Werkinstructie":<span className={s.recipeMissingBadge}>Zonder recept</span>}</span><button disabled={!canManage || saving || item.productionBlocked} className={s.planButton} onClick={() => setModal({ type: "task", itemId: item.id, departmentId: item.departmentId, date: day })}><Icon name="plus" size={14} />Inplannen</button></div>)}{catalog.length === 0 && <Empty title="Geen onderdelen gevonden" text="Pas de zoekopdracht of filters aan." />}</div>
      </> : view === "recipes" ? <RecipeReferences view={referenceView} onView={setReferenceView} demo={demo} readOnly={!!live?.readOnlyPreview} addRequest={thicknessAdd}>
        <div className={s.sectionIntro}><p>Zoek een werkrecept of los onderdeel. Hoeveelheden worden op de productiekaart omgerekend.</p>{!demo && canManageData && <Link className={s.secondaryButton} href="/bakkerij/productie/beheer/recepten">Recepten beheren</Link>}</div>
        <div className={s.listToolbar}><Search value={query} onChange={setQuery} placeholder="Zoek naam, artikel, ingrediënt of instructie…"/><select aria-label="Type recept" value={kindFilter} onChange={e=>setKindFilter(e.target.value)}><option value="all">Alle recepten & onderdelen</option><option value="product">Eindproducten</option><option value="component">Halffabricaten</option><option value="activity">Werkzaamheden</option><option value="unlinked">Zonder recept</option><option value="incomplete">Recept aanvullen</option></select><DepartmentSelect value={department} onChange={setDepartment}/></div>
        <div className={s.workRecipeList}><div className={s.workRecipeHeading}><span>Recept / onderdeel</span><span>Afdeling</span><span>Basisopbrengst</span><span>Inhoud</span></div>{state.items.filter(item=>{
          const recipe=recipeList.find(r=>r.id===item.recipeId);
          return !item.id.startsWith("wedding:") && (department==="all" || item.departmentId===department) && (kindFilter==="all" || (kindFilter==="unlinked"?!recipe&&item.kind!=="activity":kindFilter==="incomplete"?!!recipe&&(!recipe.yield||!recipe.ingredients.length||!recipe.steps.length):item.kind===kindFilter)) && matchesProductionSearch(query,[item.name,item.articleNumber,item.note,...(recipe?.ingredients.map(i=>i.name) || []),...(recipe?.steps || [])]);
        }).sort((a,b)=>a.name.localeCompare(b.name,"nl-NL")).map(item=>{const recipe=recipeList.find(r=>r.id===item.recipeId);return <button key={item.id} className={s.workRecipeRow} onClick={()=>setModal({type:"item-detail",id:item.id})}><span><strong>{item.name}</strong><small><span className={`${s.typeBadge} ${item.kind==="component"?s.halfBadge:s.finalBadge}`}>{KIND_LABELS[item.kind]}</span>{item.articleNumber && ` · ${item.articleNumber}`}{item.productionBlocked && " · Recept controleren"}{!recipe && item.kind!=="activity" && <span className={s.recipeMissingBadge}>Zonder recept</span>}{recipe && !recipe.ingredients.length && <span className={s.recipeMissingBadge}>Leeg recept</span>}</small></span><span className={s.workRecipeDepartment}>{departmentName(item.departmentId)}</span><span>{recipe?.yield?`${quantity(recipe.yield)} ${productionUnit(item)}`:recipe?"Nog invullen":"—"}</span><span className={s.workRecipeContents}>{recipe?`${recipe.ingredients.length} ingrediënten · ${recipe.steps.length} stappen`:item.kind==="activity"?"Werkinstructie":"Koppelen of nieuw recept"}<Icon name="chevron" size={14}/></span></button>;})}</div>
      </RecipeReferences> : view === "ingredients" ? <>
        {!demo&&<div className={s.infoNote}><Icon name="box"/><Link href="/bakkerij/productie/decoraties">Chocoladedecoraties · codelijst en foto’s ↗</Link></div>}
        <div className={s.sectionIntro}><p>Gedeelde grondstoffen en leveranciersspecificaties voor alle afdelingen.</p><span>SpecsPlaza</span></div>
        <div className={s.infoNote}><Icon name="link" /><p>{demo ? "Voorbeeld van de bestaande SpecsPlaza-koppeling." : "Specificaties worden gedeeld met het grondstoffenbeheer."} {canManageData && <Link href="/bakkerij/productie/beheer/ingredienten">Open grondstoffenbeheer</Link>}</p></div>
        <div className={s.ingredientList}>{ingredientList.map(i => <article key={i.id}><div className={s.itemGlyph}><Icon name="leaf" /></div><div><h2>{i.name}</h2><p>{i.supplier} · {i.unit}</p></div><div className={s.ingredientSpec}><span className={i.linked ? s.recipeLinked : s.recipeMissing}>{i.linked && <Icon name="link" size={13} />}{i.specification}</span><small>{demo ? "Voorbeeld allergenen" : "Allergenen"}: {i.allergens}</small></div></article>)}</div>
      </> : view === "stock" ? live ? <ProductionInventory/> : <>
        <div className={s.sectionIntro}><p>{demo ? "Voorbeeldvoorraad plus afgeronde productie." : "Hier staan je productieregistraties. Een actuele voorraad is nog niet aangesloten."} Werkelijke voorraad vraagt ook registratie van verbruik en uitgifte.</p></div>
        <div className={s.listToolbar}><Search value={query} onChange={setQuery} placeholder="Zoek een product of onderdeel…" /><DepartmentSelect value={department} onChange={setDepartment} /></div>
        <div className={s.stockTable}><div className={s.stockHeader}><span>Product / onderdeel</span><span>Startvoorraad</span><span>Geproduceerd</span><span>{demo ? "Voorbeeldtotaal" : "Voorraad"}</span></div>{catalog.filter(i => i.kind !== "activity").map(i => <div className={s.stockRow} key={i.id}><button onClick={() => setModal({ type: "item-detail", id: i.id })}><strong>{i.name}</strong><small>{departmentName(i.departmentId)} · {i.unit}</small></button><span>{!demo && !i.stockKnown ? "Onbekend" : quantity(i.stock)}</span><span className={s.recipeLinked}>+{quantity(output.get(i.id) || 0)}</span><strong>{!demo && !i.stockKnown ? "Onbekend" : quantity(i.stock + (output.get(i.id) || 0))} <small>{i.unit}</small></strong></div>)}</div>
      </> : <>
        <div className={s.settingsGrid}><section className={s.settingCard}><Icon name="screen" size={24} /><h2>Jouw weekbord</h2><label className={s.checkboxRow}><input type="checkbox" checked={physicalKeyboard} onChange={event=>setPhysicalKeyboard(event.target.checked)}/><span>Fysiek toetsenbord<small>Schermtoetsenbord verbergen · alleen dit apparaat</small></span></label>{keyboardStorageError&&<p role="status">Deze browser kan de toetsenbordkeuze niet onthouden.</p>}<p>Pas het bord aan voor de werkplek of het grote scherm.</p><label className={s.checkboxRow}><input type="checkbox" checked={weekend} onChange={e => setWeekend(e.target.checked)} /><span>Zondag ook tonen</span></label>{!newLayout&&<label className={s.checkboxRow}><input type="checkbox" checked={largeText} onChange={e => setLargeText(e.target.checked)} /><span>Grotere tekst in het weekbord</span></label>}<button className={s.secondaryButton} onClick={() => navigate("planning")}><Icon name="grid" />Open planning</button></section><section className={s.settingCard}><Icon name="box" size={24} /><h2>{demo ? "Van preview naar productie" : "Werkversie in gebruik"}</h2><p>{demo ? "Deze versie gebruikt uitsluitend voorbeeldgegevens en bewaart je aanpassingen lokaal." : "Je planning en onderdelen worden gedeeld opgeslagen. Bestellingen, verbruik en verkoopprognoses worden in volgende stappen aangesloten."}</p><ol><li>Weekbord en werkwijze samen beoordelen.</li><li>Recepten, grondstoffen en koppelingen controleren en overzetten.</li><li>Met één afdeling testen en daarna uitbreiden.</li><li>Bestellingen, voorraad en verkoopgegevens aansluiten.</li></ol>{demo ? <button className={s.textLink} onClick={() => setModal({ type: "reset" })}>Voorbeeldgegevens herstellen</button> : canManageData && <Link className={s.textLink} href="/bakkerij/productie/beheer/recepten">Receptuurgegevens beheren</Link>}</section></div>
        {live && canManageData && <ProductionWeekArchive/>}
        {live?.canManageScreenMessages&&<section className={s.settingCard}><Icon name="screen" size={24}/><h2>Schermberichten</h2><Link className={s.secondaryButton} href="/bakkerij/productie/schermberichten">Bericht voor de bakkerij klaarzetten<Icon name="arrow"/></Link></section>}
        {canManage && !!state.removedTasks?.length && <section className={s.settingCard}><h2>Verwijderde taken</h2><p>Geplande taken blijven herstelbaar. Recepten en onderdelen zijn behouden.</p><div className={s.removedTaskList}>{[...state.removedTasks].reverse().map(({task})=><div key={task.id}><span><strong>{state.items.find(i=>i.id===task.itemId)?.name}</strong><small>{dateLabel(task.date,true)} · {task.operation}</small></span><button disabled={saving} className={s.secondaryButton} onClick={()=>void restore(task.id)}>Herstellen</button></div>)}</div></section>}
      </>}
    </div></main>
    {message && <div className={`${s.toast} ${notificationError ? s.errorToast : ""}`} role="status"><Icon name={notificationError ? "warning" : "check"} /><span>{message}</span><button onClick={() => setMessage("")} aria-label="Melding sluiten"><Icon name="close" size={16} /></button></div>}
    {view==="planning"&&live?.screenAccount&&<>
      <BakeryScreenMessages blocked={saving||!!modal||!!quickRecipeItem||!!dragged||!connectionHealthy}/>
      <BirthdayScreensaver/>
    </>}
    {quickRecipeView&&<ModalFrame title={quickRecipeView.recipeId?"Werkrecept aanpassen":"Recept snel invoeren"} subtitle={quickRecipeView.name} onClose={()=>setQuickRecipeItem(null)}><div className={s.dialogBody}>{live?<QuickRecipeForm accountId={accountId} key={`${quickRecipeItem}:${quickRecipeTask}`} taskId={quickRecipeTask} item={quickRecipeView} ingredients={ingredientList} getRevision={()=>revisionRef.current} recipeRevision={live.recipeRevision} onSaved={onRefresh||(()=>Promise.resolve())} onClose={()=>setQuickRecipeItem(null)}/>:<p>In de live omgeving kun je hier de basisopbrengst, grondstoffen en werkwijze vastleggen.</p>}</div></ModalFrame>}
    {modal?.type==="offer" && <ModalFrame wide title={`Weekaanbieding · week ${weekNumber(modal.week)}`} subtitle={modal.label} onClose={()=>setModal(null)}><div className={s.dialogBody}><img className={s.offerFull} src={modal.imageUrl} alt={`Weekaanbieding week ${weekNumber(modal.week)}`}/></div><footer className={s.dialogFooter}><button className={s.primaryButton} onClick={()=>setModal(null)}>Terug naar het bord</button></footer></ModalFrame>}
    {modal?.type==="offer-manage" && canManageData && <ModalFrame wide title="Weekaanbieding beheren" onClose={()=>{setModal(null);void onRefresh?.();}}><div className={`${s.dialogBody} ${s.resourceSurface}`}><OfferManager embedded hideTopNav initialTab="beheer" lockedTab="beheer" initialBeheerView="voorpagina" initialOfferWeek={modal.week}/></div><footer className={s.dialogFooter}><button className={s.primaryButton} onClick={()=>{setModal(null);void onRefresh?.();}}>Terug naar het bord</button></footer></ModalFrame>}
    {modal?.type === "task" && modal.priorId && state.tasks.find(task=>task.id===modal.priorId)?.productionStage ? <ProductionStageForm state={state} priorId={modal.priorId} today={today} busy={saving} onClose={()=>setModal(null)} onPlan={command=>plan(command)}/> : modal?.type === "task" && <TaskForm week={week} showSunday={weekend} combineDefault={newLayout} onRecipe={itemId=>{setQuickRecipeTask(undefined);setQuickRecipeItem(itemId);}} onNewItem={()=>setModal({type:"item",returnTo:{date:modal.date,departmentId:modal.departmentId,fromCell:modal.fromCell}})} state={state} initial={modal} today={today} onClose={() => setModal(null)} onPlan={command=>plan(command,modal.refreshId)} />}
    {modal?.type === "item" && <ItemForm state={state} onClose={() => setModal(null)} onSave={async next => { const error=await persist(next,"Onderdeel toegevoegd. Je kunt het direct inplannen."); if (!error) setModal(modal.returnTo?{type:"task",...modal.returnTo,itemId:next.items.at(-1)?.id}:null); return error; }} />}
    {correctionTask && correctionItem && <ModalFrame title={correctionItem.name} subtitle="Productie corrigeren" onClose={()=>{if(!saving)setModal(null);}}><CompletedQuantityForm readOnly={live?.readOnlyPreview} key={correctionTask.id} task={correctionTask} item={correctionItem} completedDate={state.productionWork?.completions?.[correctionTask.id]?.productionDate ?? (state.productionWork?.completions?.[correctionTask.id] ? productionDay(state.productionWork.completions[correctionTask.id].at) : correctionTask.date)} recipe={state.productionWork?.overrides?.[correctionTask.id] || recipeList.find(recipe=>recipe.id===correctionItem.recipeId)} busy={saving} onCommand={work} onClose={()=>setModal(null)}/></ModalFrame>}
    {completionTask && completionItem && <ModalFrame title={completionItem.name} subtitle="Snel afronden" onClose={()=>{if(!saving)setModal(null);}}><QuickTaskCompletion readOnly={live?.readOnlyPreview} key={completionTask.id} state={state} task={completionTask} item={completionItem} recipes={recipeList} busy={saving} onCommand={work} onClose={()=>setModal(null)}/></ModalFrame>}
    {selectedTask && selectedTaskItem && (!newLayout || modal?.type==="detail"&&modal.advanced) && <TaskDetail onItem={()=>setModal({type:"item-detail",id:selectedTaskItem.id})} onRecipe={()=>{setModal(null);setQuickRecipeTask(selectedTask.id);setQuickRecipeItem(selectedTaskItem.id);}} onWork={work} key={selectedTask.id} task={selectedTask} item={selectedTaskItem} state={state} onClose={() => setModal(null)} onStatus={status => changeStatus(selectedTask.id, status)} onMove={move} onReturn={()=>returnToRequests(selectedTask.id)} onRemove={whole=>remove(selectedTask.id,whole)} onRefreshPlan={()=>setModal({type:"task",refreshId:selectedTask.id,itemId:selectedTask.itemId,date:selectedTask.date,departmentId:selectedTask.departmentId})} onOpenTask={id=>setModal({type:"detail",id})} onNext={() => setModal({ type: "task", date: selectedTask.date, departmentId: selectedTask.departmentId, itemId: selectedTask.itemId, priorId: selectedTask.id })} />}
    {selectedItem && <ItemDetail onRecipe={()=>{setModal(null);setQuickRecipeTask(undefined);setQuickRecipeItem(selectedItem.id);}} key={`${selectedItem.id}:${selectedItem.recipeId || "loose"}`} item={selectedItem} state={state} onClose={()=>setModal(null)} onPlan={()=>setModal({type:"task",itemId:selectedItem.id,departmentId:selectedItem.departmentId,date:day})} onLink={recipeId=>connectRecipe(selectedItem.id,recipeId)} onUpdate={changes=>updateItem(selectedItem.id,changes)}/>}
    {modal?.type === "attention" && <ModalFrame title="Aandacht deze week" subtitle={`${BOARDS.find(b => b.id === board)?.name} · week ${weekNumber(week)}`} onClose={() => setModal(null)}><div className={s.dialogBody}>{attention.length ? attention.map(t => <button className={s.attentionRow} key={t.id} onClick={() => setModal({ type: "detail", id: t.id })}><Icon name="warning" /><span><strong>{state.items.find(i => i.id === t.itemId)?.name}</strong><small>{dateLabel(t.date, true)} · {[...(recipeUpdates.has(t.id)?["Recept gewijzigd · controleer de planning."]:[]),...taskIssues(t, state.tasks,state.items)].join(" ")}</small></span><Icon name="chevron" size={16} /></button>) : <Empty title="Geen aandachtspunten" text="Alle taken in deze voorbeeldweek kunnen volgens de huidige planning doorlopen." />}</div></ModalFrame>}
    {modal?.type === "reset" && <ModalFrame title="Voorbeeld herstellen?" onClose={() => setModal(null)}><div className={s.dialogBody}><p>Je lokale wijzigingen aan dit productievoorbeeld worden vervangen door de oorspronkelijke voorbeeldweek. Live gegevens worden niet geraakt.</p></div><footer className={s.dialogFooter}><button className={s.secondaryButton} onClick={() => setModal(null)}>Annuleren</button><button className={s.primaryButton} onClick={() => { setState(initialPreviewState()); setModal(null); setWeek(DEMO_WEEK); setDay(DEMO_TODAY); notify("Oorspronkelijke voorbeeldweek hersteld."); }}>Herstel voorbeeld</button></footer></ModalFrame>}
  </div></div></WorkspaceContext.Provider>;
}

function Search({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) { return <label className={s.search}><Icon name="search" /><span className={s.srOnly}>{placeholder}</span><input type="search" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} /></label>; }
function DepartmentSelect({ value, onChange }: { value: string; onChange: (v: DepartmentId | "all") => void }) { return <select aria-label="Afdeling" value={value} onChange={e => onChange(e.target.value as DepartmentId | "all")}><option value="all">Alle afdelingen</option>{DEPARTMENTS.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select>; }
function Empty({ title, text }: { title: string; text: string }) { return <div className={s.empty}><Icon name="box" size={28} /><h2>{title}</h2><p>{text}</p></div>; }

function TaskForm({ week, showSunday=false, combineDefault=false, state, initial, today, onClose, onPlan, onNewItem, onRecipe }: { week?:string; showSunday?:boolean; combineDefault?:boolean; onRecipe:(itemId:string)=>void; onNewItem:()=>void; state: PreviewState; initial: NonNullable<Extract<Modal, { type: "task" }>>; today:string; onClose: () => void; onPlan:(command:PlanCommand)=>Promise<string|undefined> }) {
  const {recipes:recipeList,saving}=useContext(WorkspaceContext);
  const refreshing=state.tasks.find(t=>t.id===initial.refreshId);
  const settings=refreshing?currentPlanCommand(state,refreshing):undefined;
  const prior=state.tasks.find(task=>task.id===initial.priorId);
  const initialItem=state.items.find(item=>item.id===initial.itemId);
  const initialRecipe=recipeList.find(recipe=>recipe.id===initialItem?.recipeId);
  const [error,setError]=useState("");
  const [itemId,setItemId]=useState(initial.itemId || "");
  const [amount,setAmount]=useState(String(settings?.amount || prior?.quantity || initialRecipe?.yield || 1));
  const [amountMode,setAmountMode]=useState<"quantity"|"batches">(settings?.amountMode || "quantity");
  const fixedDay=!!initial.fromCell&&!prior&&!refreshing;
  const chooseDays=!prior&&!refreshing;
  const selectedWeek=week || mondayOf(initial.date || today);
  const initialDate=chooseDays && mondayOf(initial.date || today)!==selectedWeek ? selectedWeek : initial.date || today;
  const [date,setDate]=useState(initialDate);
  const [selectedDates,setSelectedDates]=useState<string[]>([initialDate]);
  const [repeatReview,setRepeatReview]=useState<PlanCommand|null>(null);
  const [bakeryAction,setBakeryAction]=useState<"Produceren"|"Afbakken">(prior ? "Afbakken" : "Produceren");
  const [note,setNote]=useState(refreshing?.note || "");
  const [butter,setButter]=useState("");
  const [stageId,setStageId]=useState("");
  const [sourceQuantities,setSourceQuantities]=useState<Record<string,string>>({});
  const [useAvailable,setUseAvailable]=useState(false);
  const dayOptions=Array.from({length:showSunday||selectedDates.includes(addDays(selectedWeek,6))?7:6},(_,index)=>addDays(selectedWeek,index));
  function toggleDay(value:string) {
    const next=(selectedDates.includes(value)?selectedDates.filter(day=>day!==value):[...selectedDates,value]).sort();
    setSelectedDates(next);setDate(next[0] || selectedWeek);setError("");
  }
  const [departmentId,setDepartmentId]=useState<DepartmentId>(initial.departmentId || "dessert");
  const [includePreparation,setIncludePreparation]=useState(()=>{
    const selected=state.items.find(i=>i.id===initial.itemId),recipe=recipeList.find(r=>r.id===selected?.recipeId);
    return refreshing?!!settings?.preparation:!initial.priorId && !!recipe?.semiFinishedItems?.length && recipe.yield>0;
  });
  const [estimatedMinutes, setEstimatedMinutes] = useState(refreshing?.minutes !== undefined ? String(refreshing.minutes) : "");
  const [plannedCrewSize, setPlannedCrewSize] = useState(String(refreshing?.plannedCrewSize ?? 1));
  const [combine,setCombine]=useState(settings?.preparation?.combine ?? combineDefault);
  const daysBefore=settings?.preparation?.daysBefore ?? 0;
  const [choices,setChoices]=useState<Record<string,PreparationChoice>>(() => settings?.preparation?.choices || defaultPreparationChoices(recipeList, initialRecipe?.id));
  const [dayInputs,setDayInputs]=useState<Record<string,string>>({});
  const item=state.items.find(i=>i.id===itemId),recipe=recipeList.find(r=>r.id===item?.recipeId);
  const pickerItems = useMemo(() => {
    const recipes = new Map(recipeList.map(candidate => [candidate.id, candidate]));
    return state.items.filter(candidate => !candidate.id.startsWith("wedding:")).map(candidate => ({
      ...candidate,
      searchValues: recipes.get(candidate.recipeId || "")?.ingredients.map(ingredient => ingredient.name),
    }));
  }, [state.items, recipeList]);
  const repairTargets = useMemo(() => {
    const seen = new Set<string>();
    const canonical = item && recipeList.find(recipe => item.id === `recipe:${recipe.id}`);
    const firstRecipe = item?.recipeId || canonical?.id;
    const queue = firstRecipe ? [firstRecipe] : [];
    for (let index = 0; index < queue.length && seen.size < 250; index++) {
      const id = queue[index];
      if (seen.has(id)) continue;
      seen.add(id);
      const linked = recipeList.find(candidate => candidate.id === id);
      for (const child of linked?.semiFinishedItems || []) queue.push(child.recipeId);
    }
    return state.items.filter(candidate => candidate.recipeId
      ? seen.has(candidate.recipeId)
      : candidate.id.startsWith("recipe:") && seen.has(candidate.id.slice(7)) && recipeList.some(recipe => recipe.id === candidate.id.slice(7)));
  }, [item, recipeList, state.items]);
  const hasPreparation=!!recipe?.semiFinishedItems?.length && !prior;
  const route=refreshing && !refreshing.productionStage ? undefined : productionRoute(item,refreshing);
  const stageIndex=route ? Math.max(0,route.steps.indexOf(stageId || route.steps[0])) : 0;
  const followingStage=!!route && !refreshing && stageIndex>0;
  const parties=item && route && followingStage ? stageParties(state,item,route,stageIndex,date) : [];
  const stageSources=useAvailable ? [] : selectedPartySources(parties,sourceQuantities);
  const stageQuantity=stageSources.reduce((sum,source)=>sum+source.quantity,0);
  const enterAmount=!followingStage || useAvailable;
  const availableQuantity=Number(amount)*(amountMode==="batches" ? recipe?.yield || 0 : 1);
  const repeats=chooseDays && !followingStage && selectedDates.length>1;
  const bakerySteps=!route && (departmentId==="bak" || departmentId==="brood") && !!item && item.kind!=="activity";
  const stage=refreshing?.productionStage || (!refreshing && !prior && route ? {stepId:route.steps[stageIndex],sources:stageSources,...(followingStage && useAvailable ? {availableQuantity} : {})} : undefined);
  const operation=refreshing?.operation || stage?.stepId || (bakerySteps ? bakeryAction : plannedOperation(item?.kind,hasPreparation,!!prior));
  const bakeOff=operation==="Afbakken";
  const recordsOutput=refreshing ? refreshing.recordsOutput : item?.kind!=="activity" && !bakeOff && !(prior && state.tasks.some(task=>task.batchId===prior.batchId && task.recordsOutput));
  const priorId=prior?.id;
  const preview:PlanCommand={task:{id:refreshing?.id || "preview-plan",itemId,departmentId,date,operation,status:"planned",note:"",source:"manual",batchId:"preview-batch",recordsOutput,...(refreshing?.productionStage?{productionStage:refreshing.productionStage}:{}),...(estimatedMinutes!==""?{minutes:Number(estimatedMinutes)}:{}),plannedCrewSize:Number(plannedCrewSize),...(priorId?{dependsOn:priorId}:{})},amount:enterAmount?Number(amount):stageQuantity,amountMode:enterAmount?amountMode:"quantity",...(stage?{stage}:{}),...(repeats?{dates:[...selectedDates]}:{}),
    ...(includePreparation && hasPreparation && !bakeOff && !followingStage?{preparation:{daysBefore,choices,...(combineDefault||settings?.preparation?.combine!==undefined?{combine}: {})}}:{})};
  const availableParties={...state,tasks:state.tasks.filter(task=>task.id!==refreshing?.id && (!refreshing || task.generatedFor!==refreshing.id))};
  const proposal=preparationProposal(state,recipeList,preview);
  const review=refreshing?recipePlanChanges(state,recipeList,refreshing,preview):undefined;
  const fromCell=fixedDay;
  const categoryContext=initial.departmentId ? departmentName(departmentId) : "";
  const formContext=fromCell ? [categoryContext,dateLabel(date,true)].filter(Boolean).join(" · ") : categoryContext || undefined;
  const dateField=<label className={s.field}>Productiedatum<input type="date" required value={date} min={prior?.date} onChange={e=>setDate(e.target.value)}/></label>;
  const clearDayInput=(id:string)=>setDayInputs(current=>{
    const next={...current};
    delete next[id];
    return next;
  });
  const updateChoice=(id:string,change:PreparationChoice)=>{
    setError("");
    if(change.date!==undefined)clearDayInput(id);
    setChoices(current=>({...current,[id]:{...current[id],...change}}));
  };
  function changePreparationDays(id:string,value:string) {
    setDayInputs(current=>({...current,[id]:value}));
    const days=Number(value);
    if(value!=="" && Number.isInteger(days) && days>=0 && days<=30) {
      updateChoice(id,{date:undefined,daysBefore:days});
    }
  }
  function finishPreparationDays(id:string,value:string) {
    if(dayInputs[id]===undefined)return;
    const days=Number(value);
    if(Number.isInteger(days) && days>=0 && days<=30) {
      updateChoice(id,{date:undefined,daysBefore:days});
      clearDayInput(id);
    }
  }
  function chooseItem(id:string) {
    const selected=state.items.find(i=>i.id===id),recipe=recipeList.find(r=>r.id===selected?.recipeId);
    setItemId(id);setButter("");setStageId("");setSourceQuantities({});setUseAvailable(false);
    setDayInputs({});
    setAmount(String(recipe?.yield || 1));
    setAmountMode("quantity");
    setPlannedCrewSize("1");
    setEstimatedMinutes("");setChoices(defaultPreparationChoices(recipeList, recipe?.id));setError("");
    setIncludePreparation(!initial.priorId && !!recipe?.semiFinishedItems?.length && !!recipe && recipe.yield>0);
    if(!initial.departmentId && selected)setDepartmentId(selected.departmentId);
  }
  function editRecipe(id: string) {
    setError("");
    onRecipe(id);
  }
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(repeatReview){setError(await onPlan(repeatReview) || "");return;}
    if(chooseDays&&!selectedDates.length){setError("Kies een dag.");return;}if(proposal.errors.length){setError(proposal.errors[0]);return;}
    const id=refreshing?.id || newId("task");
    const command:PlanCommand={...preview,task:{id,itemId,departmentId,date,operation,status:"planned",note,source:refreshing?.source||prior?.source||"manual",batchId:refreshing?.batchId || prior?.batchId || `batch-${id}`,recordsOutput,...(refreshing?.productionStage?{productionStage:refreshing.productionStage}:{}),
      ...(estimatedMinutes!==""?{minutes:Number(estimatedMinutes)}:{}),plannedCrewSize:Number(plannedCrewSize),...(refreshing?.dueDate||prior?.dueDate?{dueDate:refreshing?.dueDate||prior?.dueDate}:{}),...(prior?{dependsOn:prior.id}:{})}};
    if(repeats){setRepeatReview(command);return;}
    setError(await onPlan(command) || "");
  }
  return <ModalFrame title={repeatReview?"Meerdere dagen inplannen?":refreshing?"Planning bijwerken":prior?"Volgende productiestap":"Productie inplannen"} subtitle={prior?`Na ${prior.operation} · ${dateLabel(prior.date,true)}`:formContext} onClose={onClose}>
    <form onSubmit={submit} onChangeCapture={()=>setError("")}>
      {repeatReview ? <div className={`${s.dialogBody} ${s.repeatReview}`}><h3>{item?.name}</h3><p><strong>{quantity(proposal.quantity)} {item?.unit} per dag</strong>{bakerySteps ? ` · ${operation.toLocaleLowerCase("nl-NL")}` : ""}</p><p>{selectedDates.map(value=>dateLabel(value,true)).join(" · ")}</p><p>Je plant dit recept {selectedDates.length} keer in.</p>{error && <p className={s.formError} role="alert">{error}</p>}</div> : <div className={`${s.dialogBody} ${s.quickPlanBody}`}>
        <ProductionItemPicker label="Wat wil je maken?" required value={itemId} onChange={chooseItem} disabled={!!prior || !!refreshing} items={pickerItems}/>
        <div className={s.planQuickLinks}>
          {item && item.kind!=="activity" && <button type="button" className={s.textLink} disabled={saving} onClick={()=>editRecipe(item.id)}><Icon name="book" size={14}/>{item.recipeId?"Recept aanpassen":"Recept snel invoeren"}</button>}
          {!prior&&!refreshing&&<button type="button" className={s.textLink} onClick={onNewItem}><Icon name="plus" size={14}/>Zonder recept toevoegen</button>}
        </div>
        {route && !refreshing && <fieldset className={s.planOperation}><legend>Productiestap</legend><div>{route.steps.map((step,index)=><button type="button" key={step} aria-pressed={index===stageIndex} disabled={saving} onClick={()=>{setStageId(step);setSourceQuantities({});setUseAvailable(false);setSelectedDates([date]);setError("");}}>{step}</button>)}</div><small>Voorraad telt mee na afronden van {route.steps[route.stockStep]}.</small></fieldset>}
        {route?.packSize && <p className={s.calculatedAmount}>1 doosje = {route.packSize} truffels</p>}
        {route && followingStage && <label className={s.checkboxRow}><input type="checkbox" checked={useAvailable} disabled={saving} onChange={event=>{setUseAvailable(event.target.checked);setSourceQuantities({});setError("");}}/><span>Vorige stap is al gedaan, maar staat niet in de planning<small>Alleen ‘{route.steps[stageIndex]}’ inplannen. De eerdere stappen worden niet opnieuw als gemaakt geboekt.</small></span></label>}
        {item && route && followingStage && !useAvailable && <ProductionPartyPicker state={state} item={item} route={route} index={stageIndex} date={date} today={today} quantities={sourceQuantities} onChange={setSourceQuantities} disabled={saving}/> }
        {bakerySteps && !refreshing && <fieldset className={s.planOperation}><legend>Wat ga je doen?</legend><div>{(["Produceren","Afbakken"] as const).map(action=><button type="button" key={action} aria-pressed={bakeryAction===action} onClick={()=>{setBakeryAction(action);setError("");if(action==="Afbakken"){setAmountMode("quantity");setAmount("1");}}}>{action}</button>)}</div>{bakeOff && <small>Van eerder gemaakte voorraad.</small>}</fieldset>}
        {recipe && enterAmount && <fieldset className={s.planOperation}><legend>Hoeveelheid invoeren</legend><div>{(["quantity","batches"] as const).map(mode=><button type="button" key={mode} aria-pressed={amountMode===mode} disabled={mode==="batches"&&!(recipe.yield>0)} onClick={()=>{setAmountMode(mode);setAmount(mode==="batches"?"1":String(recipe.yield||1));}}>{mode==="quantity"?`Aantal ${productionUnit(item)}`:"× basisrecept"}</button>)}</div></fieldset>}
        <div className={s.formGrid}>
          {enterAmount && <label className={s.field}>{amountMode==="batches"?`Basisrecept ×${repeats?" per dag":""}`:`Aantal${repeats?" per dag":""} (${productionUnit(item) || "eenheid"})`}<input type="number" min="0.000001" max="1000000" step="any" required value={amount} onChange={e=>setAmount(e.target.value)}/></label>}
          <label className={s.field}>Afdeling<select value={departmentId} onChange={e=>setDepartmentId(e.target.value as DepartmentId)}>{DEPARTMENTS.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
          {item&&<><label className={s.field}>Tijd (minuten)<input name="minutes" type="number" min="0" max="1440" step="any" value={estimatedMinutes} onChange={event=>setEstimatedMinutes(event.target.value)} placeholder="Geschatte duur"/></label><label className={s.field}>Aantal personen<input name="plannedCrewSize" type="number" required min="1" max="20" step="1" value={plannedCrewSize} onChange={event=>setPlannedCrewSize(event.target.value)}/></label></>}
          {(!fromCell&&!chooseDays || followingStage&&!fixedDay)&&dateField}
        </div>
        {route?.packSize && recipe && !followingStage && <label className={s.field}>Of rekenen vanuit kg boter<input inputMode="decimal" type="number" min="0" step="any" value={butter} placeholder="Bijv. 10" onChange={event=>{const value=event.target.value;setButter(value);const ingredient=recipe.ingredients.find(row=>/^(roomboter|boter)$/i.test(row.name.trim()));const kg=ingredient?.unit==="gram"?ingredient.quantity/1000:ingredient?.unit==="kg"?ingredient.quantity:0;if(kg>0 && Number(value)>0){setAmountMode("batches");setAmount(String(Number(value)/kg));}}}/></label>}
        {chooseDays&&!followingStage&&<details className={s.planDetails} open={!fixedDay||undefined}><summary>{selectedDates.length===1?dateLabel(date,true):`${selectedDates.length} dagen`} · dagen kiezen</summary><fieldset className={s.planDays}><legend>Dagen</legend><div>{dayOptions.map(value=><label key={value} className={selectedDates.includes(value)?s.planDaySelected:undefined}><input type="checkbox" checked={selectedDates.includes(value)} onChange={()=>toggleDay(value)}/><span>{dateLabel(value)}</span></label>)}</div></fieldset></details>}
        {repeats&&<p className={s.planRepeatNotice} role="status"><Icon name="warning" size={14}/>Let op, je plant dit recept {selectedDates.length} keer in, met dezelfde hoeveelheid per dag.</p>}
        {item && enterAmount && amountMode==="batches" && proposal.quantity>0 && !proposal.errors.length && <p className={s.calculatedAmount} role="status">{Number(amount).toLocaleString("nl-NL",{maximumFractionDigits:2})}× basisrecept = <strong>{quantity(proposal.quantity)} {productionUnit(item)}</strong></p>}
        {hasPreparation && !bakeOff && !followingStage && <details className={s.planDetails} open={proposal.rows.some(row=>row.included&&row.date>row.latestDate)||undefined}><summary>Halffabricaten · {includePreparation?`${proposal.rows.filter(row=>row.included).length} meeplannen`:"niet meeplannen"}</summary><section className={s.preparationSection}>
          <label className={s.checkboxRow}><input type="checkbox" checked={includePreparation} disabled={!(recipe!.yield>0)} onChange={e=>setIncludePreparation(e.target.checked)}/><span>Halffabricaten apart meenemen</span></label>
          {includePreparation && <>
            <div className={s.preparationList}>{proposal.rows.map(row=>{
              const dateInvalid=row.included && row.date>row.latestDate;
              const leadDays=Math.round((Date.parse(row.latestDate)-Date.parse(row.date))/86400000);
              return <div className={`${s.preparationRow} ${!row.included?s.preparationExcluded:""} ${dateInvalid?s.preparationInvalid:""}`} key={row.recipeId}>
                <label className={s.preparationName}><input type="checkbox" aria-label={`Meemaken: ${row.name}`} checked={row.included} onChange={e=>updateChoice(row.recipeId,{include:e.target.checked})}/><span><strong>{row.name}</strong><small>{quantity(row.quantity)} {row.unit}</small></span></label>
                <label className={s.preparationDays}><input type="number" min="0" max="30" step="1" required disabled={!row.included} aria-label={`Dagen ervoor ${row.name}`} inputMode="numeric" value={dayInputs[row.recipeId]??leadDays} onChange={e=>changePreparationDays(row.recipeId,e.target.value)} onBlur={e=>finishPreparationDays(row.recipeId,e.target.value)}/><span>dagen ervoor</span></label>
                <details className={s.preparationOptions}>
                  <summary aria-label={`Extra instellingen ${row.name}`}><Icon name="settings" size={15}/></summary>
                  <div className={s.formGrid}>
                    <label className={s.field}>Partij<select aria-label={`Partij ${row.name}`} value={choices[row.recipeId]?.sourceTaskId || ""} onChange={event=>updateChoice(row.recipeId,{sourceTaskId:event.target.value || undefined})}><option value="">Nieuwe partij maken</option>{state.tasks.filter(task=>task.itemId===row.itemId && task.recordsOutput && !task.stockFulfillmentId && task.date<=row.date && remainingParty(availableParties,task)+1e-6>=row.quantity).map(task=><option key={task.id} value={task.id}>{dateLabel(task.date,true)} · {quantity(remainingParty(availableParties,task))} {productionUnit(state.items.find(item=>item.id===task.itemId))} vrij · {task.status==="done"?"gemaakt":"gepland"}</option>)}</select></label>
                    <label className={s.field}>Datum<input type="date" aria-label={`Productiedatum ${row.name}`} aria-invalid={dateInvalid||undefined} disabled={!row.included} max={row.latestDate} value={row.date} onChange={e=>updateChoice(row.recipeId,{date:e.target.value,daysBefore:undefined})}/></label>
                    <label className={s.field}>Afdeling<select aria-label={`Afdeling ${row.name}`} disabled={!row.included} value={row.departmentId} onChange={e=>updateChoice(row.recipeId,{departmentId:e.target.value as DepartmentId})}>{DEPARTMENTS.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
                  </div>
                  <button type="button" className={s.textLink} disabled={saving} aria-label={`Recept aanpassen ${row.name}`} onClick={()=>editRecipe(row.itemId)}><Icon name="book" size={13}/>Recept aanpassen</button>
                  {row.included&&<div className={s.preparationWork}>
                    <label className={s.field}>Geschatte tijd (min)<input aria-label={`Geschatte tijd ${row.name}`} type="number" min="0" max="1440" step="any" value={row.minutes??""} onChange={event=>updateChoice(row.recipeId,{minutes:event.target.value===""?null:Number(event.target.value)})} placeholder="Optioneel"/></label>
                  </div>}
                </details>
                {dateInvalid&&<button type="button" className={s.dateRepair} onClick={()=>updateChoice(row.recipeId,{date:undefined,daysBefore:0})}>Zet op {dateLabel(row.latestDate,true)}</button>}
              </div>;
            })}</div>
            {combineDefault&&<details className={s.planDetails}><summary>Batchinstellingen</summary><label className={s.checkboxRow}><input type="checkbox" checked={combine} onChange={event=>setCombine(event.target.checked)}/><span>Gelijke onderdelen op dezelfde dag samen maken</span></label></details>}
            {proposal.rows.some(row=>row.included&&row.date<today)&&<p className={s.planWarning}>Een halffabricaat staat vóór vandaag. Controleer het aantal dagen ervoor.</p>}
          </>}
        </section></details>}
        <details className={s.planDetails}>
          <summary>Notitie</summary>
          <label className={s.field}>Notitie<textarea name="note" rows={2} maxLength={1000} value={note} onChange={event=>setNote(event.target.value)}/></label>
        </details>
        {review&&<PlanChanges changes={review.changes}/>}
        {(error||!!item&&proposal.errors.length>0)&&<div className={s.formError} role="alert"><p>{error || (followingStage && !useAvailable && stageQuantity<=0 ? "Kies een hoeveelheid uit een eerdere partij, of vink aan dat de vorige stap al gedaan is." : proposal.errors[0])}</p>{repairTargets.length>0&&<div className={s.recipeRepairLinks}>{repairTargets.map(target=><button type="button" key={target.id} disabled={saving} onClick={()=>editRecipe(target.id)}><Icon name="book" size={14}/>{target.name}</button>)}</div>}</div>}
      </div>}
      <footer className={s.dialogFooter}><button type="button" className={s.secondaryButton} disabled={saving} onClick={()=>repeatReview?setRepeatReview(null):onClose()}>{repeatReview?"Terug":"Annuleren"}</button><button type="submit" className={s.primaryButton} disabled={saving||!item||chooseDays&&!selectedDates.length||proposal.errors.length>0}>{saving?"Opslaan…":repeatReview?`Ja, ${selectedDates.length} dagen inplannen`:refreshing?"Planning bijwerken":repeats?`${selectedDates.length} dagen inplannen`:"Inplannen"}</button></footer>
    </form>
  </ModalFrame>;
}

function PlanChanges({changes}:{changes:ReturnType<typeof recipePlanChanges>["changes"]}) {
  return <div className={s.planChanges} aria-label="Vergelijking met huidige planning">{changes.length?changes.map((change,index)=><div key={index}><strong>{change.name}</strong><span>{change.before===undefined?"Nieuw":`${quantity(change.before)} ${change.unit}`} → {change.after===undefined?"Vervalt":`${quantity(change.after)} ${change.unit}`}{change.detail && <small>{change.detail}</small>}</span></div>):<p>De berekende hoeveelheden komen overeen met de planning.</p>}</div>;
}

function ItemForm({ state, onClose, onSave }: { state: PreviewState; onClose: () => void; onSave: (s: PreviewState) => Promise<string | undefined> }) {
  const [error, setError] = useState("");
  const [steps, setSteps] = useState(["Produceren"]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const data = new FormData(e.currentTarget);
    try { const error=await onSave(addItem(state, { id: newId("item"), name: String(data.get("name")), kind: data.get("kind") as ItemKind, departmentId: data.get("department") as DepartmentId, unit: data.get("unit") as ItemUnit, note: String(data.get("note")), stock: 0, stockKnown:false, ...(data.get("kind") !== "activity" ? {productionSteps:steps} : {}) })); if(error) setError(error); }
    catch (e) { setError((e as Error).message); }
  }
  return <ModalFrame title="Onderdeel toevoegen" subtitle="Eén keer toevoegen, daarna altijd terug te vinden." onClose={onClose}><form onSubmit={submit}><div className={s.dialogBody}><label className={s.field}>Naam<input name="name" required maxLength={120} placeholder="Bijvoorbeeld: soezenbodems" /></label><div className={s.formGrid}><label className={s.field}>Type<select name="kind" defaultValue="component"><option value="component">Onderdeel / halffabricaat</option><option value="product">Verkoopproduct</option><option value="activity">Werkzaamheid</option></select></label><label className={s.field}>Eenheid<select name="unit" defaultValue="stuks">{["stuks", "gram", "kg", "ml", "liter", "platen", "taak"].map(u => <option key={u} value={u}>{u}</option>)}</select></label></div><label className={s.field}>Standaardafdeling<select name="department">{DEPARTMENTS.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label><label className={s.field}>Werkinstructie of opmerking<textarea name="note" rows={3} maxLength={1000} /></label><details className={s.moveDetails}><summary>Productiestappen</summary><ProductionStepsField value={steps} onChange={setSteps}/></details><div className={s.infoNote}><Icon name="book" /><p>Een recept is niet nodig om te beginnen. Je kunt later een passend recept koppelen.</p></div>{error && <p className={s.formError} role="alert">{error}</p>}</div><footer className={s.dialogFooter}><button type="button" className={s.secondaryButton} onClick={onClose}>Annuleren</button><button type="submit" className={s.primaryButton}>Onderdeel toevoegen</button></footer></form></ModalFrame>;
}

function TaskDetail({ task, item, state, onClose, onStatus, onMove, onNext, onRemove, onReturn, onRefreshPlan, onOpenTask, onRecipe, onItem, onWork }: { task: Task; item: Item; state: PreviewState; onClose: () => void; onStatus: (s: TaskStatus) => Promise<string | undefined>; onMove: (id: string, date: string, departmentId: DepartmentId) => Promise<string | undefined>; onNext: () => void; onRemove:(wholeProduction?:boolean)=>Promise<string|undefined>; onReturn:()=>Promise<string|undefined>; onRefreshPlan:()=>void; onOpenTask:(id:string)=>void; onRecipe?:()=>void; onItem?:()=>void; onWork:(command:WorkCommand)=>Promise<string|undefined> }) {
  const [error, setError] = useState("");
  const [removing,setRemoving] = useState(false);
  const [returning,setReturning] = useState(false);
  const {recipes:recipeList,canManage,saving}=useContext(WorkspaceContext);
  const recipe = state.productionWork?.overrides?.[task.id]||recipeList.find(r => r.id === item.recipeId);
  const review=!task.generatedFor && !task.dependsOn?recipePlanChanges(state,recipeList,task):undefined;
  const updateBlock=recipePlanUpdateBlock(state,task);
  const issues = taskIssues(task, state.tasks,state.items);
  const following=state.tasks.filter(t=>requiredTaskIds(t).includes(task.id));
  const production=recipeProductionTasks(state.tasks,task.id),productionIds=new Set(production.map(t=>t.id));
  const externalFollowing=state.tasks.filter(t=>!productionIds.has(t.id) && requiredTaskIds(t).some(id=>productionIds.has(id)));
  const removalBlock=production.some(t=>t.status!=="planned")?"Deze productie bevat gestarte, afgeronde of geblokkeerde taken. Alleen een volledig geplande productie kan in één keer worden verwijderd.":externalFollowing.length?"Een onderdeel is ook nodig voor een andere productie. Verwijder eerst die gekoppelde vervolgstap.":"";
  const related=production.filter(t=>t.id!==task.id);
  function stepLink(step:Task,dependent=false) {
    const product=state.items.find(i=>i.id===step.itemId);
    return <button key={step.id} className={s.preparationLink} aria-label={`Open ${dependent?"gekoppelde vervolgstap":"productiestap"}: ${product?.name || step.operation} · ${step.operation} · ${dateLabel(step.date,true)}`} onClick={()=>onOpenTask(step.id)}><span><strong>{product?.name || step.operation}</strong><small>{step.operation} · {quantity(step.quantity)} {product?.unit} · {dateLabel(step.date,true)}</small></span><Icon name="chevron" size={16}/></button>;
  }
  return <ModalFrame title={`${quantity(task.quantity)} ${productionUnit(item)} ${item.name}`} subtitle={`${dateLabel(task.date, true)} · ${departmentName(task.departmentId)}`} onClose={onClose}><div className={`${s.dialogBody} ${s.taskDetailBody}`}>
    {removing ? <section className={s.removalPanel} aria-label="Productie verwijderen"><h3>Wat wil je verwijderen?</h3>
      {following.length>0 && <div className={s.removalDependencies}><p>Verwijder eerst de gekoppelde vervolgstap{following.length>1?"pen":""}:</p>{following.map(step=>stepLink(step,true))}</div>}
      {production.length>1 && <><h4>Deze receptproductie · {production.length} taken</h4><ul className={s.removalList}>{[...production].sort((a,b)=>a.date.localeCompare(b.date)).map(step=><li key={step.id}><span><strong>{state.items.find(i=>i.id===step.itemId)?.name}</strong><small>{quantity(step.quantity)} {state.items.find(i=>i.id===step.itemId)?.unit} · {step.operation} · {dateLabel(step.date,true)}</small></span><span>{STATUS_LABELS[step.status]}</span></li>)}</ul></>}
      {removalBlock && <p className={s.formError}>{removalBlock}</p>}{externalFollowing.filter(step=>!following.some(t=>t.id===step.id)).map(step=>stepLink(step,true))}
      <div className={s.removalActions}><button className={s.secondaryButton} disabled={saving} onClick={()=>{setRemoving(false);setError("");}}>Annuleren</button><button className={s.deleteButton} disabled={saving || following.length>0} onClick={async()=>setError(await onRemove() || "")}>Alleen deze taak verwijderen</button>{production.length>1 && <button className={s.deleteButton} disabled={saving || !!removalBlock} onClick={async()=>setError(await onRemove(true) || "")}>Hele receptproductie verwijderen</button>}</div>
    </section> : <>
      <div className={s.taskDetailSummary}><strong>{task.operation}</strong><span className={`${s.statusPill} ${s[`task_${task.status}`]}`}>{STATUS_LABELS[task.status]}</span></div>
      {task.note && !(task.generatedFor && task.note.startsWith("Meegepland voor ")) && <div className={s.detailNote}>{task.note}</div>}
      {issues.length>0 && <div className={s.issueBox}><Icon name="warning"/><ul>{issues.map(i=><li key={i}>{i}</li>)}</ul></div>}
      {review?.changed && <section className={s.recipeUpdate}><h3>Recept gewijzigd</h3><PlanChanges changes={review.changes}/>{review.errors.map(message=><p key={message} role="alert">{message}</p>)}{canManage && <button disabled={saving || !!updateBlock} className={s.secondaryButton} onClick={onRefreshPlan}>Met actueel recept bijwerken</button>}{updateBlock && <p>{updateBlock}</p>}</section>}
      <TaskWorkPanel state={state} task={task} item={item} recipes={recipeList} busy={saving} onCommand={onWork}/>{recipe?.type==="semiFinished"&&<PreparationControl recipeId={item.recipeId!} state={state} busy={saving} onCommand={onWork}/>}<RecipeContent override={recipe} recipeId={recipe?.id} amount={task.quantity} note={item.note} hideAllergens heading="Recept" />{canManage && onRecipe && item.kind!=="activity" && <button disabled={saving} className={s.secondaryButton} onClick={onRecipe}><Icon name="book" size={15}/>{item.recipeId?"Werkrecept aanpassen":"Recept snel invoeren"}</button>}{canManage && onItem && !item.recipeId && item.kind!=="activity" && <button disabled={saving} className={s.secondaryButton} onClick={onItem}><Icon name="link" size={15}/>Naam of recept koppelen</button>}

      {related.length>0 && <details className={s.moveDetails}><summary><Icon name="link" size={15}/>Productiestappen & halffabricaten</summary><div className={s.stepsChain}>{related.map(step=>stepLink(step))}</div></details>}
      {canManage && <details className={s.moveDetails}><summary><Icon name="move" size={15}/>Planning aanpassen of volgende stap toevoegen</summary>
        {!state.productionWork?.timers?.[task.id]&&task.status!=="done"&&<button disabled={saving} className={s.secondaryButton} onClick={async()=>setError(await onStatus(task.status==="blocked"?"planned":"blocked")||"")}>{task.status==="blocked"?"Deblokkeren":"Blokkeren"}</button>}
        {task.status==="planned" && !task.generatedFor && !task.dependsOn && !task.weddingCode && item.kind!=="activity" && <div>{returning?<><p>Deze productie uit de week halen en terugzetten bij de verzoeken?</p><button disabled={saving} className={s.primaryButton} onClick={async()=>setError(await onReturn()||"")}>Terugzetten</button><button disabled={saving} className={s.textLink} onClick={()=>setReturning(false)}>Annuleren</button></>:<button disabled={saving} className={s.secondaryButton} onClick={()=>setReturning(true)}>Terug naar productieverzoeken</button>}</div>}
        {task.minutes!==undefined && <p className={s.fieldHint}>{durationLabel(task.minutes)} werktijd</p>}
        {task.dueDate && <p className={s.fieldHint}>Benodigd: {dateLabel(task.dueDate,true)}</p>}
        {!review?.changed && !task.generatedFor && !task.dependsOn && recipe && <button disabled={saving || !!updateBlock} className={s.secondaryButton} onClick={onRefreshPlan}>Met actueel recept bijwerken</button>}
        <form onSubmit={async e => { e.preventDefault(); const data = new FormData(e.currentTarget); setError(await onMove(task.id, String(data.get("date")), data.get("department") as DepartmentId) || ""); }}><label className={s.field}>Datum<input name="date" type="date" defaultValue={task.date} required /></label><label className={s.field}>Afdeling<select name="department" defaultValue={task.departmentId}>{DEPARTMENTS.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label><button disabled={saving} className={s.secondaryButton} type="submit">Verplaatsen</button></form><button disabled={saving} className={s.textLink} onClick={onNext}><Icon name="plus" size={15} />Volgende stap in deze batch</button>
      </details>}
    </>}
    {error && <p className={s.formError} role="alert">{error}</p>}
  </div><footer className={s.dialogFooter}>
    {canManage && task.status==="planned" && <button disabled={saving} aria-label="Geplande taak verwijderen" title="Geplande taak verwijderen" aria-expanded={removing} className={`${s.taskIconButton} ${s.taskDeleteButton}`} onClick={async()=>{setError("");if(following.length || production.length>1)setRemoving(!removing);else setError(await onRemove() || "");}}><Icon name="trash" size={19}/></button>}
    <button className={`${s.taskIconButton} ${s.taskBackButton}`} onClick={onClose} aria-label="Terug naar het bord" title="Terug naar het bord"><Icon name="back" size={20}/></button>
  </footer></ModalFrame>;
}

function ItemDetail({ item, state, onClose, onPlan, onLink, onUpdate, onRecipe }: { item: Item; state: PreviewState; onClose: () => void; onPlan: () => void; onLink: (id: string) => Promise<string|undefined>; onUpdate:(changes:Partial<Item>)=>Promise<string|undefined>; onRecipe?:()=>void }) {
  const {recipes:recipeList,canManage,saving}=useContext(WorkspaceContext);
  const [error,setError]=useState("");
  const [recipeId, setRecipeId] = useState(item.recipeId || "");
  const recipe=recipeList.find(r=>r.id===item.recipeId);
  const temporary = !item.recipeId && !recipeList.some(r=>item.id===`recipe:${r.id}`) && item.kind!=="activity";
  const [viewAmount,setViewAmount]=useState(()=>String(recipe?.yield || 1));
  const [multiplier,setMultiplier]=useState("1");
  const parsedAmount=Number(viewAmount.replace(",","."));
  const validAmount=Number.isFinite(parsedAmount) && parsedAmount>0 && parsedAmount<=1000000;
  function changeAmount(value:string) {
    setViewAmount(value);
    const amount=Number(value.replace(",","."));
    setMultiplier(recipe && recipe.yield>0 && amount>0 ? String(Number((amount/recipe.yield).toFixed(8))).replace(".",",") : "");
  }
  function changeMultiplier(value:string) {
    setMultiplier(value);
    const factor=Number(value.replace(",","."));
    setViewAmount(recipe && factor>0 && Number.isFinite(factor) ? String(Number((recipe.yield*factor).toFixed(8))) : "");
  }
  const compatible = recipeList.filter(r => r.unit === item.unit);
  return <ModalFrame title={item.name} subtitle={`${KIND_LABELS[item.kind]} · ${departmentName(item.departmentId)} · ${productionUnit(item)}`} onClose={onClose}>
    <div className={s.dialogBody}>
      {temporary && <span className={s.recipeMissingBadge}><Icon name="warning" size={13}/>Zonder recept</span>}
      {canManage && onRecipe && item.kind!=="activity" && <div className={s.itemRecipeActions}><button disabled={saving} className={s.secondaryButton} onClick={onRecipe}><Icon name="book" size={15}/>{item.recipeId?"Recept aanpassen":temporary?"Nieuw recept maken":"Recept herstellen"}</button></div>}
      {recipe && recipe.yield>0 && <div className={s.recipeCalculator}>
        <label className={s.field}>Berekenen voor ({productionUnit(item)})<input aria-label="Hoeveelheid werkrecept" type="number" min="0.000001" max="1000000" step="any" value={viewAmount} onChange={e=>changeAmount(e.target.value)}/></label>
        <label className={s.field}>× basisrecept<input aria-label="Aantal keer basisrecept" type="text" inputMode="decimal" value={multiplier} onChange={e=>changeMultiplier(e.target.value)} placeholder="Bijv. 1,5 of 6" /></label>
        <button type="button" className={s.secondaryButton} onClick={()=>{setViewAmount(String(recipe.yield));setMultiplier("1");}}>1 basisrecept · {quantity(recipe.yield)} {productionUnit(item)}</button>
      </div>}
      {recipe && recipe.yield>0 && !validAmount ? <p className={s.formError} role="status">Vul een hoeveelheid groter dan 0 en maximaal 1.000.000 {productionUnit(item)} in.</p> : <RecipeContent recipeId={item.recipeId} amount={validAmount?parsedAmount:recipe?.yield || 1} note={item.note} />}
      {canManage && !item.recipeId && item.kind!=="activity" && <form className={s.recipeLinkForm} onSubmit={async e=>{e.preventDefault();setError(await onLink(recipeId)||"");}}>
        <SearchableChoice label="Bestaand recept koppelen" choices={compatible.map(r=>({id:r.id,name:r.name,description:`${r.yield} ${r.unit}`,searchValues:r.ingredients.map(i=>i.name)}))} value={recipeId} onChange={setRecipeId} required disabled={saving} placeholder="Zoek een recept of ingrediënt…"/>
        <button className={s.secondaryButton} disabled={saving || !recipeId} type="submit"><Icon name="link" size={15}/>Koppelen</button>
      </form>}
      {canManage && <form className={s.recipeLinkForm} onSubmit={async e=>{
        e.preventDefault();
        const data=new FormData(e.currentTarget);
        setError(await onUpdate({departmentId:data.get("department") as DepartmentId,note:String(data.get("note")),...(temporary?{name:String(data.get("name"))}:{})})||"");
      }}>
        {temporary && <label className={s.field}>Naam onderdeel<input name="name" defaultValue={item.name} required maxLength={120} disabled={saving}/></label>}
        <label className={s.field}>Standaardafdeling<select name="department" defaultValue={item.departmentId} disabled={saving}>{DEPARTMENTS.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <label className={s.field}>Opmerking<textarea name="note" rows={2} defaultValue={item.note} maxLength={1000} disabled={saving}/></label>
        <button disabled={saving} className={s.secondaryButton}>Wijzigingen opslaan</button>
      </form>}
      {error && <p className={s.formError} role="alert">{error}</p>}
      <RecipeWorkHistory state={state} recipes={recipeList} itemId={item.id} quantity={validAmount?parsedAmount:recipe?.yield||1} unit={item.unit}/>
      <div className={s.detailFacts}>{state.tasks.filter(t=>t.itemId===item.id).length} ingeplande taken</div>
    </div>
    <footer className={s.dialogFooter}><button className={s.secondaryButton} onClick={onClose}>Sluiten</button><button disabled={!canManage || saving || item.productionBlocked} className={s.primaryButton} onClick={onPlan}><Icon name="plus" size={16}/>Inplannen</button></footer>
  </ModalFrame>;
}

function RecipeContent({ recipeId, amount, note, hideAllergens=false, heading, override }: { override?:import("../../productie/planning").DemoRecipe; recipeId?: string; amount: number; note: string; hideAllergens?:boolean; heading?:string }) {
  const {recipes:recipeList,demo}=useContext(WorkspaceContext);
  const recipe = override||recipeList.find(r => r.id === recipeId);
  return <section className={s.recipeContent}><h3><Icon name="book" size={17} />{recipe ? heading || recipe.name : "Werkinstructie"}</h3>{note && <p>{note}</p>}{recipe ? <>{recipe.reviewRequired && <p className={s.formError}>Dit bronrecept bevat ontbrekende grondstoffen of onderdelen. De oorspronkelijke verwijzingen zijn bewaard; controleer ze vóór productie.</p>}{demo && <span className={s.exampleLabel}>VOORBEELDRECEPT · GEEN PRODUCTIE-INSTRUCTIE</span>}<div className={s.ingredientAmounts}>{recipe.ingredients.map((i,index) => <div key={`${i.name}-${index}`}><span>{i.name}</span><strong>{(i.quantity > 0 ? quantity(recipe.yield > 0 ? i.quantity * amount / recipe.yield : i.quantity) : "Nog invullen")} {i.unit}</strong></div>)}</div><small className={s.fieldHint}>{recipe.yield > 0 ? `Geschaald naar ${quantity(amount)} ${productionUnit({recipeId:recipe.id,unit:recipe.unit})} · basis ${recipe.yield} ${productionUnit({recipeId:recipe.id,unit:recipe.unit})}` : "Basisopbrengst ontbreekt; bronhoeveelheden worden ongeschaald getoond."}</small><ol>{recipe.steps.map(step => <li key={step}>{step}</li>)}</ol>{!hideAllergens && <p className={s.allergenNote}>{demo ? "Voorbeeld allergenen" : "Opgegeven allergenen"}: {recipe.allergens.join(", ") || "Nog controleren"}.</p>}</> : <p className={s.fieldHint}>Nog geen recept gekoppeld. Dit onderdeel blijft gewoon selecteerbaar en in te plannen.</p>}</section>;
}

function isPreviewState(value: unknown): value is PreviewState {
  return validWorkspace(value,demoRecipes);
}

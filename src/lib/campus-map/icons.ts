import {
  ArrowLeft, Mic, Search, LocateFixed, Info, X, Scan, Tags, Plus, Minus, Box, Map, Rotate3d, Mouse, MousePointer2,
  ChevronLeft, ChevronRight, LayoutGrid, GraduationCap, Landmark, Utensils, Trophy, BusFront, MapPin,
  CircleParking, Monitor, Play, Pause, Footprints, School, Flag, type IconNode,
} from 'lucide'
import type { Place } from './campus'

const icons = {ArrowLeft, Mic, Search, LocateFixed, Info, X, Scan, Tags, Plus, Minus, Box, Map, Rotate3d, Mouse, MousePointer2,
  ChevronLeft, ChevronRight, LayoutGrid, GraduationCap, Landmark, Utensils, Trophy, BusFront, MapPin,
  CircleParking, Monitor, Play, Pause, Footprints, School, Flag}
type Icon = keyof typeof icons
type CategoryStyle = {name:Place['category']|'All'; label:string; icon:Icon; color:string}
export const categories:CategoryStyle[] = [
  {name:'All',label:'All places',icon:'LayoutGrid',color:'#0b0b0c'},
  {name:'Academic',label:'Academics',icon:'GraduationCap',color:'#2c63ce'},
  {name:'Landmark',label:'Landmarks',icon:'Landmark',color:'#8a51bb'},
  {name:'Food',label:'Food',icon:'Utensils',color:'#cc5c14'},
  {name:'Sports',label:'Sports',icon:'Trophy',color:'#17825a'},
  {name:'Transport',label:'Transport',icon:'BusFront',color:'#176d81'},
]
const symbols:Record<string,Icon>={admin:'Landmark',cse:'Monitor',statue:'MapPin',parking:'CircleParking',gate:'Flag',north:'School'}

export function icon(name:Icon):string {
  const nodes:IconNode=icons[name]
  const markup=nodes.map(([tag,attrs])=>'<'+tag+' '+Object.entries(attrs).map(([key,value])=>key+'="'+value+'"').join(' ')+'/>').join('')
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">'+markup+'</svg>'
}
export function setIcons(root:ParentNode):void {
  root.querySelectorAll<HTMLElement>('[data-icon]').forEach(i=>{i.outerHTML=icon(i.dataset.icon as Icon)})
}
export function badge(p:Place):string {
  const theme=categories.find(c=>c.name===p.category)!
  return '<span class="icon" style="--tone:'+theme.color+'">'+icon(symbols[p.id]??theme.icon)+'</span>'
}

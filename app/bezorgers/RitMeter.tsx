import styles from './ritten.module.css';

export default function RitMeter({done,total,status,title}:{done:number;total:number;status:string;title:string}){
 const angle=195+(total?done/total:0)*150;
 const point=(deg:number,r:number)=>[(70+r*Math.cos(deg*Math.PI/180)).toFixed(2),(61+r*Math.sin(deg*Math.PI/180)).toFixed(2)].join(' ');
 return <div className={styles.dash}><div><strong>{title}</strong><span>● {status}</span></div>
 <div role="img" aria-label={done+' van '+total+' stops klaar'} className={styles.meter}>
 <svg viewBox="0 0 140 70" aria-hidden="true" fill="none" strokeLinecap="round"><path stroke="#b5c5b0" strokeWidth="2" d={'M '+point(195,58)+' A 58 58 0 0 1 '+point(345,58)}/>
 {Array.from({length:11},(_,i)=><path key={i} stroke="#dbe8d5" strokeWidth="2" d={'M '+point(195+i*15,52)+' L '+point(195+i*15,i%5===0?43:48)}/>)}
 <path d={'M70 61 L '+point(angle,43)} stroke="#f59375" strokeWidth="4"/><circle cx="70" cy="61" r="4" fill="#fed500"/></svg>
 <b>{done} / {total}</b><small>stops klaar</small></div></div>;
}

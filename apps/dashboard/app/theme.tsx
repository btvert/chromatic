'use client';
import {useEffect,useState} from 'react';
export default function Theme(){
 const [light,setLight]=useState(false);
 useEffect(()=>{setLight(document.documentElement.dataset.theme==='light');},[]);
 function toggle(){const next=!light;document.documentElement.dataset.theme=next?'light':'dark';setLight(next);try{localStorage.setItem('chromatic-theme',next?'light':'dark');}catch{}}
 return <button type="button" className="theme-switch" role="switch" aria-checked={light} onClick={toggle} aria-label="Light mode" title={light?'Switch to dark mode':'Switch to light mode'}><span aria-hidden="true">{light?'☀':'☾'}</span></button>;
}

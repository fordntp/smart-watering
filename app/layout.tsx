import type {Metadata} from 'next';
import './globals.css';
export const metadata:Metadata={title:'Smart Watering | Garden controller',description:'Smart garden irrigation dashboard'};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="th"><body>{children}</body></html>}

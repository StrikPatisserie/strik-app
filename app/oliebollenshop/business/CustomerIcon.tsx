import Image from 'next/image';

export default function CustomerIcon({shop=false}:{shop?:boolean}) {
  return <Image alt="" width={21} height={19} unoptimized
    style={{display:'inline-block',objectFit:'contain',verticalAlign:'middle',marginRight:6,transform:shop?'scale(1.55)':undefined}}
    src={shop?'/strik%20logo%20icon.svg':'/oliebollen/albert-heijn.svg'}/>;
}

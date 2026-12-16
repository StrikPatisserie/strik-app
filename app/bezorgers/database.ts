import type {Database,Json} from "../lib/supabase/types";

export type DeliveryDatabase={public: Omit<Database["public"],"Tables"|"Views"|"Functions"> & {
  Functions:Database["public"]["Functions"] & {
    bezorg_bus_toewijzen:{Args:{p_dag:string;p_rondes:Json};Returns:undefined};
  };
  Tables:Database["public"]["Tables"] & {
      bezorg_ritten: {
        Row: { dag:string; ronde:string; bezorger:string|null; versie:number; rit:Json };
        Insert: { dag:string; ronde:string; bezorger:string|null; versie:number; rit:Json };
        Update: { bezorger?:string|null; versie?:number; rit?:Json };
        Relationships: [];
      };
  };
    Views: {
      bezorg_kratboek: {Row:{id:string;dag:string;ronde:string;tijd:number;bezorger:string;plek:string;naam:string;adres:string;geleverd:number[];retour:number[]}; Relationships:[]};
      bezorg_kratsaldi: {Row:{plek:string;naam:string;adres:string;saldo:number[]}; Relationships:[]};
    };
}};

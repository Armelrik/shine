import { Pool } from "pg";
import { neon } from "@neondatabase/serverless";

let pool: Pool | undefined;
export function database(){
 const url=process.env.DATABASE_URL;
 if(!url)throw new Error("La boutique est en préparation. La connexion Neon doit être configurée.");
 return neon(url);
}
export function migrationPool(){
 const url=process.env.DATABASE_URL_UNPOOLED;
 if(!url)throw new Error("L’URL directe Neon est requise pour les migrations.");
 return pool ??= new Pool({connectionString:url,ssl:{rejectUnauthorized:false},max:2});
}
export function ligdiHeaders(){return {Apikey:process.env.LIGDICASH_API_KEY!,Authorization:`Bearer ${process.env.LIGDICASH_API_TOKEN}`,"Content-Type":"application/json",Accept:"application/json"};}

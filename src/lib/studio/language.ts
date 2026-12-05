export type StudioLanguage='en'|'es-419';
export const spanishVoices=[
 {id:'paola',name:'Paola · clear & friendly',voiceId:'08048dfe7e0140c3b673841e139436f4',preview:'https://resource2.heygen.ai/voice_preview/ALJL2q8Er3IBwRJtkvLp.mp3'},
 {id:'emiliano',name:'Emiliano · confident',voiceId:'70bc24b8126c446c8cf50fc1a01eb834',preview:'https://resource2.heygen.ai/voice_preview/w5rS9EKr5K9wa2TqmeqB.mp3'},
];
export function voiceForLanguage(language:StudioLanguage,voice:string|undefined,englishVoiceId:string){
 if(language==='en')return {voice_id:englishVoiceId};
 const selected=spanishVoices.find(v=>v.id===voice);if(!selected)throw new Error('Select a Spanish voice');
 return {voice_id:selected.voiceId,voice_settings:{locale:'es-419',speed:1.0,engine_settings:{engine_type:'mockingbird'}}};
}
export function disclosedScript(script:string,language:StudioLanguage){
 const spanish=language==='es-419';
 if(spanish && /inteligencia artificial|presentad[oa].*\bIA\b/i.test(script))return script;
 if(!spanish && /AI[- ](?:presented|generated)/i.test(script))return script;
 return (spanish?'Esta es una promoción presentada con inteligencia artificial. ':'This is an AI-presented promotion. ')+script;
}

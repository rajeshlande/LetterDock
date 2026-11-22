// Seed appointment letters (en / mr / hi). User can edit these in-app.
export const SEED_TEMPLATES = [
  {
    name: 'Appointment Letter (English)',
    language: 'en' as const,
    isDefault: true,
    filenamePattern: '{{Name}}_{{Employee ID}}_Appointment_Letter',
    whatsappPhoneColumn: 'Phone',
    whatsappMessage: 'Hello {{Name}},\nPlease find your appointment letter attached.\nRegards,\n{{company_name}}',
    bodyHtml: `<p style="text-align: right">Date: {{today}}</p>
<p>To,<br/><strong>{{Name}}</strong><br/>Employee ID: {{Employee ID}}</p>
<p><strong>Subject: Letter of Appointment</strong></p>
<p>Dear {{Name}},</p>
<p>We are pleased to appoint you as <strong>{{Designation}}</strong> in the <strong>{{Department}}</strong> department of {{company_name}}, with effect from <strong>{{Joining Date}}</strong>. Your place of work will be {{City}}.</p>
<p>Your annual remuneration will be ₹ {{Salary}}, subject to statutory deductions and the company's policies in force from time to time. You will also be eligible for benefits and leave in accordance with the company's HR policy manual.</p>
<p>Please sign and return the duplicate copy of this letter as an acceptance of these terms and conditions.</p>
<p>We congratulate you on your appointment and look forward to a mutually rewarding association.</p>
<p>Yours sincerely,<br/><br/><br/><strong>For {{company_name}}</strong><br/>Authorised Signatory</p>`,
  },
  {
    name: 'नियुक्ती पत्र (मराठी)',
    language: 'mr' as const,
    isDefault: false,
    filenamePattern: '{{Name}}_{{Employee ID}}_Niyukti_Patra',
    whatsappPhoneColumn: 'Phone',
    whatsappMessage: 'नमस्कार {{Name}},\nआपले नियुक्ती पत्र सोबत जोडले आहे.\nधन्यवाद,\n{{company_name}}',
    bodyHtml: `<p style="text-align: right">दिनांक: {{today}}</p>
<p>प्रति,<br/><strong>{{Name}}</strong><br/>कर्मचारी क्रमांक: {{Employee ID}}</p>
<p><strong>विषय: नियुक्ती पत्र</strong></p>
<p>प्रिय {{Name}},</p>
<p>आम्हाला कळवताना आनंद होत आहे की आपली <strong>{{Department}}</strong> विभागात <strong>{{Designation}}</strong> या पदावर {{company_name}} येथे दि. <strong>{{Joining Date}}</strong> पासून नियुक्ती करण्यात येत आहे. आपले कार्यस्थळ {{City}} असेल.</p>
<p>आपला वार्षिक मोबदला ₹ {{Salary}} इतका असेल, जो वेळोवेळी लागू असलेल्या वैधानिक वजावटी आणि कंपनीच्या धोरणांच्या अधीन असेल. कंपनीचे कर्मचारी धोरणानुसार आपण सवलत आणि रजेसाठी पात्र असाल.</p>
<p>आपण या अटी मान्य असल्याचे दर्शविण्यासाठी या पत्राची दुसरी प्रत स्वाक्षरी करून परत करावी.</p>
<p>आपल्याला नियुक्तीच्या हार्दिक शुभेच्छा! परस्पर फायद्याच्या सहकार्याची आम्हाला खात्री आहे.</p>
<p>आपला विश्वासू,<br/><br/><br/><strong>{{company_name}} यांच्यातर्फे</strong><br/>अधिकृत स्वाक्षरी</p>`,
  },
  {
    name: 'नियुक्ति पत्र (हिन्दी)',
    language: 'hi' as const,
    isDefault: false,
    filenamePattern: '{{Name}}_{{Employee ID}}_Niyukti_Patra',
    whatsappPhoneColumn: 'Phone',
    whatsappMessage: 'नमस्ते {{Name}},\nआपका नियुक्ति पत्र संलग्न है।\nधन्यवाद,\n{{company_name}}',
    bodyHtml: `<p style="text-align: right">दिनांक: {{today}}</p>
<p>सेवा में,<br/><strong>{{Name}}</strong><br/>कर्मचारी क्रमांक: {{Employee ID}}</p>
<p><strong>विषय: नियुक्ति पत्र</strong></p>
<p>प्रिय {{Name}},</p>
<p>हमें यह सूचित करते हुए प्रसन्नता हो रही है कि {{company_name}} में <strong>{{Department}}</strong> विभाग में <strong>{{Designation}}</strong> के पद पर आपकी नियुक्ति दिनांक <strong>{{Joining Date}}</strong> से की गई है। आपका कार्यस्थल {{City}} होगा।</p>
<p>आपका वार्षिक पारिश्रमिक ₹ {{Salary}} होगा, जो समय-समय पर लागू वैधानिक कटौतियों और कंपनी की नीतियों के अधीन रहेगा। आप कंपनी की मानव संसाधन नीति के अनुसार भत्तों और अवकाश के पात्र होंगे।</p>
<p>ये शर्तें स्वीकार्य हैं, इसकी पुष्टि हेतु कृपया इस पत्र की दूसरी प्रति पर हस्ताक्षर करके लौटा दें।</p>
<p>आपकी नियुक्ति पर हार्दिक शुभकामनाएँ! परस्पर लाभदायक सहयोग की हमें आशा है।</p>
<p>भवदीय,<br/><br/><br/><strong>{{company_name}} की ओर से</strong><br/>अधिकृत हस्ताक्षरकर्ता</p>`,
  },
]

export const DEFAULT_LETTERHEAD = {
  company_name: 'Acme Services Private Limited',
  company_address: '14, Commerce Park, Andheri East, Mumbai – 400093',
  company_phone: '+91 98200 12345',
  company_email: 'hr@acmeservices.in',
  company_website: 'www.acmeservices.in',
  logo_data_uri: '',
  company_alignment: 'left',
}

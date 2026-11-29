/*
 * CSAI2401 Cloud Auth & Google Sheets Sync Configuration
 *
 * วิธีเปิดใช้งาน:
 * วาง URL ของ Google Apps Script Web App (ลงท้ายด้วย /exec) ลงในตัวแปรด้านล่าง
 * ดูขั้นตอนละเอียดใน csai2104/apps-script/README-SETUP-TH.md
 */
window.CSAI2401_CLOUD_CONFIG = {
  // ตัวอย่าง: 'https://script.google.com/macros/s/AKfycb.../exec'
  apiUrl: '',
  requireLogin: true,
  requirePin: true,
};

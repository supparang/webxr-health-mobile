'use strict';

module.exports = [
  {
    id: 'w6',
    week: 6,
    chapter: 'บทที่ 3 (ตอนที่ 2): เกณฑ์การยอมรับ การทวนสอบข้อกำหนด และการติดตามความเชื่อมโยง',
    clos: ['CLO3', 'CLO6'],
    title: 'User Stories, Given–When–Then, Use Cases และ Traceability Matrix (RTM)',
    artifact: 'ตารางข้อกำหนด–เกณฑ์ทดสอบ (User Stories + Given–When–Then + RTM)',
    summary: 'เขียน User Stories คู่กับเกณฑ์การยอมรับแบบ Given–When–Then ออกแบบ Use Cases ครอบคลุมเส้นทางทางเลือกและข้อยกเว้น ทวนสอบความตรงของข้อกำหนด (Requirements Validation) และจัดทำ Requirements Traceability Matrix (RTM)',
    obeWeek: 'สัปดาห์ที่ 6 (CRU-OBE3)',
    quiz: {
      passScore: 3,
      questions: [
        {
          id: 'w6-q1',
          prompt: 'องค์ประกอบของเกณฑ์การยอมรับแบบ Given–When–Then ในบทที่ 3.12 หมายถึงข้อใดตามลำดับ?',
          options: [
            'ชื่อไฟล์ – ภาษาที่ใช้ – สีของปุ่ม',
            'เงื่อนไขเริ่มต้น (Given) – เหตุการณ์/การกระทำที่เกิดขึ้น (When) – ผลลัพธ์ที่ตรวจสอบได้ (Then)',
            'งบประมาณ – จำนวนคน – วันที่ส่งมอบ',
            'ชื่อผู้ใช้ – รหัสผ่าน – บทบาท'
          ],
          correctIndex: 1,
          explain: 'บทที่ 3.12 ใช้โครงสร้าง Given (เงื่อนไขตั้งต้น) – When (เหตุการณ์) – Then (ผลลัพธ์ที่สังเกตและทดสอบได้ชัดเจน)'
        },
        {
          id: 'w6-q2',
          prompt: 'เหตุใด Use Case ที่ดีจึงต้องเขียนทั้ง “เส้นทางหลัก (Main Flow)”, “เส้นทางทางเลือก (Alternative Flow)” และ “เส้นทางข้อยกเว้น (Exception Flow)”? ',
          options: [
            'เพื่อให้เอกสารมีจำนวนหน้าเยอะขึ้น',
            'เพราะความล้มเหลวของระบบ AI และการบันทึกข้อมูลมักเกิดในเส้นทางทางเลือกและข้อยกเว้น เช่น เน็ตหลุด Timeout หรือ AI ความมั่นใจต่ำ',
            'เพราะเส้นทางหลักไม่ต้องทดสอบ',
            'เพื่อแทนที่แผนภาพสถาปัตยกรรมทั้งหมด'
          ],
          correctIndex: 1,
          explain: 'บทที่ 3.13 ชี้ว่าความผิดพลาดร้ายแรงมักซ่อนอยู่ใน Alternative และ Exception Flow หากไม่ระบุไว้ตั้งแต่ขั้นข้อกำหนด ทีมพัฒนาจะลืมรองรับ'
        },
        {
          id: 'w6-q3',
          prompt: 'ตารางติดตามความเชื่อมโยงของข้อกำหนด (Requirements Traceability Matrix: RTM) ใช้เพื่อวัตถุประสงค์ใด?',
          options: [
            'เชื่อมโยงแต่ละข้อกำหนด (Req ID) ไปยังองค์ประกอบการออกแบบ กรณีทดสอบ และหลักฐานยืนยัน เพื่อไม่ให้มีข้อกำหนดตกหล่นและวิเคราะห์ผลกระทบเมื่อเปลี่ยนแปลงได้',
            'นับจำนวนชั่วโมงเรียนของนักศึกษา',
            'จัดเก็บข้อมูลรหัสผ่านของผู้ใช้',
            'แทนที่การสื่อสารในทีมทั้งหมด'
          ],
          correctIndex: 0,
          explain: 'บทที่ 3.18 กำหนดให้ RTM เชื่อม Need → Requirement → Design → Test Case → Evidence อย่างตรวจสอบย้อนหลังได้'
        },
        {
          id: 'w6-q4',
          prompt: 'การตรวจสอบความตรงของข้อกำหนด (Requirements Validation) ในบทที่ 3.17 แตกต่างจากการเขียนโค้ดอย่างไร?',
          options: [
            'เป็นการตรวจสอบตั้งแต่ก่อนลงมือสร้างว่ารายการข้อกำหนดครบถ้วน ไม่ขัดแย้งกัน ทดสอบได้จริง และตรงกับภารกิจของผู้ใช้',
            'เป็นการรันโค้ดผลิตจริงบนเครื่องลูกค้าเท่านั้น',
            'เป็นการสุ่มลบข้อกำหนดที่ยากออก',
            'เป็นการปรับความเร็วของเครือข่าย'
          ],
          correctIndex: 0,
          explain: 'Requirements Validation ตรวจความถูกต้อง ครบถ้วน สอดคล้อง และความเป็นไปได้ก่อนลงทุนออกแบบและพัฒนา'
        }
      ]
    },
    fields: [
      { id: 'story', label: 'User Story + เกณฑ์ยอมรับ Given–When–Then', help: 'เขียนอย่างน้อย 2 User Stories พร้อม Given–When–Then ทั้งกรณีปกติและกรณีล้มเหลว/AI ไม่มั่นใจ' },
      { id: 'usecase', label: 'Use Case (เส้นทางหลัก / ทางเลือก / ข้อยกเว้น)', help: 'ระบุ Precondition, Main Flow, Alternative/Exception Flow และ Postcondition' },
      { id: 'rtm', label: 'Requirements Traceability Matrix (RTM)', help: 'จับคู่ Req ID → Design Component → Acceptance Criteria → Test Case ID' }
    ],
    scenarios: [
      {
        id: 'w6s1',
        title: 'HeroHealth: สมุดบันทึกความก้าวหน้าไม่ปลดล็อก (กรณีศึกษา 3)',
        brief: 'ทีมเขียนข้อกำหนดสั้น ๆ ว่า “ผู้เรียนเล่นจบแล้วต้องปลดล็อก Passport” แต่เมื่อเกิดเน็ตหลุดระหว่างบันทึกหรือส่งซ้ำสองครั้ง ระบบกลับปลดล็อกไม่ตรงกัน',
        evidence: [
          { id: 'w6s1-e1', label: 'SRS Draft', text: 'ระบุเพียง Main Flow เมื่อเน็ตปกติ ไม่มี Exception Flow สำหรับ timeout หรือ duplicate submit' },
          { id: 'w6s1-e2', label: 'Passport Rule', text: 'Passport ต้องอ้างอิงเฉพาะสถานะ confirmed=true ใน Progress Store เท่านั้น' },
          { id: 'w6s1-e3', label: 'RTM Audit', text: 'ข้อกำหนดเรื่อง retry และ relogin ไม่มี Test Case ผูกอยู่ในตาราง RTM' }
        ],
        steps: [
          {
            id: 'w6s1-step1',
            prompt: 'เกณฑ์ Given–When–Then ข้อใดอุดช่องโหว่จาก [w6s1-e1] และ [w6s1-e2] ได้ชัดเจนที่สุด?',
            options: [
              { id: 'w6s1-step1-o1', label: 'Given ผู้เรียนจบภารกิจ When การบันทึก timeout ก่อนเซิร์ฟเวอร์ตอบรับ Then UI แสดง “รอการยืนยัน” และ Passport ยังไม่ปลดล็อกจนกว่าการส่งซ้ำจะได้รับการยืนยัน', why: 'ครอบคลุม Exception Flow [w6s1-e1] และยึดกฎ Source of Truth ใน [w6s1-e2] อย่างทดสอบได้', score: 2 },
              { id: 'w6s1-step1-o2', label: 'Given ผู้เรียนเปิดเกม When กดปุ่มจบเกม Then ระบบควรทำงานได้ดี', why: 'คำว่าทำงานได้ดีทดสอบไม่ได้และไม่จัดการ timeout ตาม [w6s1-e1]', score: 0 },
              { id: 'w6s1-step1-o3', label: 'Given เน็ตปกติ When ส่งผลสำเร็จ Then ปลดล็อกทันที', why: 'ครอบคลุมเฉพาะ Main Flow แต่ยังไม่แก้ช่องโหว่ timeout ใน [w6s1-e1]', score: 1 }
            ],
            bestId: 'w6s1-step1-o1'
          },
          {
            id: 'w6s1-step2',
            prompt: 'ควรปรับปรุงตาราง RTM อย่างไรเพื่อแก้ปัญหาที่พบใน [w6s1-e3]?',
            options: [
              { id: 'w6s1-step2-o1', label: 'เพิ่มแถว REQ-RETRY และ REQ-RELOGIN เชื่อมไปยัง Save Service, Passport Guard และ Acceptance Test ที่จำลอง timeout + login ใหม่', why: 'ปิดช่องว่าง traceability ใน [w6s1-e3] และเชื่อมถึง [w6s1-e2] ครบวงจร', score: 2 },
              { id: 'w6s1-step2-o2', label: 'ลบข้อกำหนดเรื่อง retry ออกจากเอกสารจะได้ไม่มีแถวว่าง', why: 'ทำให้ปัญหาใน [w6s1-e1]–[w6s1-e3] ถูกละเลยและไปพังในห้องเรียน', score: 0 },
              { id: 'w6s1-step2-o3', label: 'ใส่แค่ชื่อไฟล์โค้ดไว้ใน RTM โดยไม่ต้องผูก Test Case', why: 'ยังตรวจสอบไม่ได้ว่าผ่านเกณฑ์ยอมรับตาม [w6s1-e3]', score: 1 }
            ],
            bestId: 'w6s1-step2-o1'
          },
          {
            id: 'w6s1-step3',
            prompt: 'ในขั้นตอน Requirements Validation ทีมควรตรวจประเด็นใดก่อนอนุมัติ SRS?',
            options: [
              { id: 'w6s1-step3-o1', label: 'ตรวจความขัดแย้งระหว่างข้อความ UI กับกฎ Passport, ความครบของ Exception Flow และความเชื่อมโยง 100% ใน RTM', why: 'ทวนสอบครบทั้ง [w6s1-e1], [w6s1-e2] และ [w6s1-e3] ก่อนเริ่มออกแบบ', score: 2 },
              { id: 'w6s1-step3-o2', label: 'ตรวจเฉพาะตัวสะกดภาษาไทยในหน้าปกเอกสาร', why: 'ไม่ตรวจความครบถ้วนของกฎระบบและ RTM ตาม [w6s1-e1]–[w6s1-e3]', score: 0 },
              { id: 'w6s1-step3-o3', label: 'ให้ผู้พัฒนาอ่านคนเดียวโดยไม่ให้ QA และตัวแทนครูร่วมตรวจ', why: 'อาจตรวจบางจุดได้ แต่ขาดมุมมองผู้ใช้และ QA สำหรับ [w6s1-e3]', score: 1 }
            ],
            bestId: 'w6s1-step3-o1'
          }
        ]
      },
      {
        id: 'w6s2',
        title: 'AI Lab Grader: ข้อกำหนดขัดแย้งกันระหว่างความเร็วกับความถูกต้อง',
        brief: 'อาจารย์ขอให้ระบบตรวจงานปฏิบัติการอัตโนมัติแสดงผลทันที แต่ในเอกสารอีกหน้ากลับระบุว่าหาก AI ไม่มั่นใจต้องส่งอาจารย์ตรวจก่อนเผยแพร่คะแนน',
        evidence: [
          { id: 'w6s2-e1', label: 'REQ-04', text: 'นักศึกษาต้องเห็นคะแนนสุดท้ายทันทีภายใน 3 วินาทีหลังส่งงานทุกคน' },
          { id: 'w6s2-e2', label: 'REQ-09', text: 'หากความมั่นใจของ AI ต่ำกว่า 0.80 ต้องรออาจารย์ตรวจสอบก่อนประกาศคะแนนทางการ' },
          { id: 'w6s2-e3', label: 'Validation Review', text: 'REQ-04 และ REQ-09 ขัดแย้งกันโดยตรงและยังไม่มี Use Case กรณีรอตรวจ' }
        ],
        steps: [
          {
            id: 'w6s2-step1',
            prompt: 'ควรแก้ไขความขัดแย้งระหว่าง [w6s2-e1] และ [w6s2-e2] อย่างไร?',
            options: [
              { id: 'w6s2-step1-o1', label: 'แยกสถานะตอบกลับทันที (รับงานแล้ว/ผลเบื้องต้น) ออกจากสถานะคะแนนทางการ และปรับ REQ-04 ให้รองรับเงื่อนไขความมั่นใจต่ำของ REQ-09', why: 'ขจัดความขัดแย้งตาม [w6s2-e3] โดยรักษาทั้งประสบการณ์เร็วและคุณภาพการตัดสิน', score: 2 },
              { id: 'w6s2-step1-o2', label: 'ปล่อยทั้งสองข้อไว้เหมือนเดิมให้โปรแกรมเมอร์เลือกเอาเอง', why: 'ปล่อยความขัดแย้งใน [w6s2-e3] ไว้ทำให้ระบบทำงานไม่สม่ำเสมอ', score: 0 },
              { id: 'w6s2-step1-o3', label: 'ยกเลิกการส่งอาจารย์ตรวจใน REQ-09 เพื่อให้เร็วขึ้น', why: 'ลดความปลอดภัยและความยุติธรรมของคะแนนตาม [w6s2-e2]', score: 1 }
            ],
            bestId: 'w6s2-step1-o1'
          },
          {
            id: 'w6s2-step2',
            prompt: 'Alternative Flow ของ Use Case “ส่งงานปฏิบัติการ” เมื่อความมั่นใจ = 0.62 ควรระบุผลลัพธ์อย่างไร?',
            options: [
              { id: 'w6s2-step2-o1', label: 'บันทึกงานสำเร็จ แสดงสถานะ “รออาจารย์ตรวจสอบ (Pending Review)” พร้อมแจ้งเวลาคาดหมาย และสร้างรายการในคิวอาจารย์', why: 'สอดคล้องกับ [w6s2-e2] และอุดช่องว่าง Use Case ตาม [w6s2-e3]', score: 2 },
              { id: 'w6s2-step2-o2', label: 'ให้คะแนน 0 ไปก่อนโดยไม่แจ้งเหตุผล', why: 'สร้างความสับสนและไม่ตรงเจตนาของ [w6s2-e2]', score: 0 },
              { id: 'w6s2-step2-o3', label: 'แสดงเฉพาะไอคอนหมุนค้างไว้จนกว่าอาจารย์จะมากดตรวจ', why: 'ขัดกับความต้องการตอบสนองเร็วใน [w6s2-e1]', score: 1 }
            ],
            bestId: 'w6s2-step2-o1'
          },
          {
            id: 'w6s2-step3',
            prompt: 'RTM สำหรับคู่ข้อกำหนดนี้ต้องผูก Test Case ขั้นต่ำใดบ้าง?',
            options: [
              { id: 'w6s2-step3-o1', label: 'TC กรณี confidence >= 0.80 (ประกาศผลทันที), TC กรณี confidence < 0.80 (สถานะ Pending Review เข้าคิวอาจารย์) และ TC กรณี AI timeout', why: 'ครอบคลุมทั้ง [w6s2-e1], [w6s2-e2] และ exception ใน [w6s2-e3]', score: 2 },
              { id: 'w6s2-step3-o2', label: 'TC ทดสอบเฉพาะกรณี confidence = 0.99 อย่างเดียว', why: 'ไม่ทดสอบเงื่อนไขหลักใน [w6s2-e2]', score: 1 },
              { id: 'w6s2-step3-o3', label: 'ไม่ต้องผูก Test Case เพราะผ่านการประชุมแล้ว', why: 'ขาดหลักฐานตรวจสอบย้อนหลังตาม [w6s2-e3]', score: 0 }
            ],
            bestId: 'w6s2-step3-o1'
          }
        ]
      }
    ],
    reflection: {
      prompt: 'สะท้อนคิด 3 ประโยค (Exit Ticket — บทที่ 3 ตอนที่ 2) เกี่ยวกับ Given–When–Then และ RTM',
      achievedPrompt: '1. สิ่งที่ทำได้แล้ว: ฉันสามารถเขียน Given–When–Then และเชื่อมโยงข้อกำหนดในตาราง RTM ได้อย่างไร?',
      evidencePrompt: '2. หลักฐานที่ใช้ยืนยัน: ฉันใช้ User Story, Exception Flow หรือแถว RTM ใดเป็นหลักฐานยืนยัน?',
      uncertaintyPrompt: '3. ประเด็นที่ยังไม่มั่นใจ / ข้อจำกัด: จุดใดในการทวนสอบข้อกำหนด (Validation) หรือการจัดทำ RTM ที่ยังอยากฝึกเพิ่ม?'
    }
  },
  {
    id: 'w7',
    week: 7,
    chapter: 'บทที่ 4 (ตอนที่ 1): การสร้างแบบจำลองระบบ สถาปัตยกรรม AI และบันทึก ADR',
    clos: ['CLO3', 'CLO6'],
    title: 'แบบจำลอง 4 มุมมอง แยก AI Service Adapter และเขียน ADR',
    artifact: 'แผนภาพ Component/Sequence + บันทึกการตัดสินใจด้านสถาปัตยกรรม (ADR)',
    summary: 'ใช้หลัก Separation of Concerns, Modularity, Cohesion/Coupling สร้างแบบจำลอง 4 มุมมอง (Context, Interaction, Structural, Behavioral) แยกขอบเขต AI Service Adapter ออกจากกฎธุรกิจและแหล่งข้อมูลหลัก พร้อมเขียน ADR',
    obeWeek: 'สัปดาห์ที่ 7 (CRU-OBE3)',
    quiz: {
      passScore: 3,
      questions: [
        {
          id: 'w7-q1',
          prompt: 'เหตุใดสถาปัตยกรรมระบบ AI ในบทที่ 4.11 จึงควรแยก “AI Service Adapter” ออกจาก “Core Business Logic / Progress Service”?',
          options: [
            'เพื่อให้เปลี่ยนรุ่นโมเดล จัดการ timeout/fallback ตรวจสอบ schema และทดสอบแยกส่วนได้โดยไม่ทำให้กฎธุรกิจและแหล่งข้อมูลหลักพัง',
            'เพื่อให้มีจำนวนไฟล์ในโปรเจกต์มากที่สุด',
            'เพื่อห้ามไม่ให้ UI ติดต่อกับกฎธุรกิจ',
            'เพราะโมเดล AI ไม่สามารถทำงานร่วมกับ API ได้'
          ],
          correctIndex: 0,
          explain: 'บทที่ 4.11 ใช้ AI Service Adapter เพื่อลด Coupling แยกความไม่แน่นอนของโมเดลออกจากกฎธุรกิจและ Source of Truth'
        },
        {
          id: 'w7-q2',
          prompt: 'หลักการออกแบบที่ดีตามบทที่ 4.2 ควรมีลักษณะของ Cohesion และ Coupling อย่างไร?',
          options: [
            'Low Cohesion และ High Coupling',
            'High Cohesion (แต่ละโมดูลมีหน้าที่ชัดเจนเป็นหนึ่งเดียว) และ Low Coupling (พึ่งพากันน้อยผ่านสัญญาที่ชัดเจน)',
            'ไม่ต้องสนใจทั้งคู่ขอให้เขียนรวมไว้ไฟล์เดียว',
            'High Coupling เสมอเพื่อให้แก้จุดเดียวแล้วเปลี่ยนทุกที่'
          ],
          correctIndex: 1,
          explain: 'High Cohesion + Low Coupling ช่วยให้บำรุงรักษาง่าย ทดสอบแยกส่วนได้ และลดผลกระทบเมื่อมีการเปลี่ยนแปลง'
        },
        {
          id: 'w7-q3',
          prompt: 'แบบจำลองระบบ 4 มุมมอง (4 System Modeling Views) ในบทที่ 4.3–4.8 ได้แก่ข้อใด?',
          options: [
            'Context, Interaction (Sequence), Structural (Class/Component), Behavioral (Activity/State)',
            'HTML, CSS, JS, JSON',
            'Cost, Time, Scope, Profit',
            'Input, Hidden, Output, Loss'
          ],
          correctIndex: 0,
          explain: 'บทที่ 4.3 ใช้มุมมองทั้ง 4 เพื่ออธิบายขอบเขต ปฏิสัมพันธ์ โครงสร้าง และพฤติกรรมของระบบอย่างรอบด้าน'
        },
        {
          id: 'w7-q4',
          prompt: 'Architecture Decision Record (ADR) ที่สมบูรณ์ควรบันทึกข้อมูลสำคัญใดบ้าง?',
          options: [
            'เฉพาะชื่อคนที่เสนอไอเดียโดยไม่ต้องบอกเหตุผล',
            'บริบทปัญหา (Context), ทางเลือกที่พิจารณา (Options), การตัดสินใจที่เลือก (Decision), เหตุผลและผลที่ตามมา/ข้อแลกเปลี่ยน (Consequences/Trade-offs)',
            'เฉพาะโค้ดสำเร็จรูปทั้งหมด',
            'รายการสีที่ใช้ในแผนภาพ'
          ],
          correctIndex: 1,
          explain: 'ADR เก็บ “เหตุผลและข้อแลกเปลี่ยน” ของการตัดสินใจเชิงสถาปัตยกรรม เพื่อตรวจสอบย้อนหลังและทบทวนเมื่อระบบวิวัฒนาการ'
        }
      ]
    },
    fields: [
      { id: 'views', label: 'แผนภาพ Component & Sequence (แยก AI Adapter)', help: 'อธิบายองค์ประกอบหลัก ลำดับการเรียกใช้ระหว่าง UI → Core Service → AI Adapter → Authoritative Store' },
      { id: 'authority', label: 'การไหลของข้อมูลและกฎ Source of Truth', help: 'ระบุว่า Component ใดมีสิทธิ์เขียนสถานะทางการ และจุดตรวจ schema อยู่ที่ใด' },
      { id: 'adr', label: 'Architecture Decision Record (ADR-001)', help: 'ระบุ Context, ทางเลือกที่เทียบ, การตัดสินใจที่เลือก และ Trade-offs/Consequences' }
    ],
    scenarios: [
      {
        id: 'w7s1',
        title: 'HeroHealth: “เกมทุกเกมบันทึกความก้าวหน้าเอง” (กรณีศึกษา 4)',
        brief: 'มินิเกม 5 เกมเขียนโค้ดบันทึกคะแนนลง storage แยกกันคนละรูปแบบและเรียก AI hint ตรงจากหน้าเว็บ ทำให้กติกาปลดล็อกไม่ตรงกันและเปลี่ยน API ทีไรต้องแก้ทั้ง 5 เกม',
        evidence: [
          { id: 'w7s1-e1', label: 'Code Audit', text: '5 เกมใช้ key และโครงสร้างสถานะไม่เหมือนกัน (high coupling กับ storage โดยตรง)' },
          { id: 'w7s1-e2', label: 'AI Integration', text: 'หน้าเกมเรียก endpoint ของ AI ตรง ๆ ไม่มี timeout/schema validator กลาง' },
          { id: 'w7s1-e3', label: 'Maintenance Cost', text: 'เมื่อปรับเกณฑ์ผ่านหรือเปลี่ยนผู้ให้บริการ AI ต้องแก้โค้ดซ้ำ 5 จุดและมักตกหล่น' }
        ],
        steps: [
          {
            id: 'w7s1-step1',
            prompt: 'การออกแบบสถาปัตยกรรมแบบใดแก้ปัญหา [w7s1-e1] และ [w7s1-e3] ได้ตรงหลัก Modularity ที่สุด?',
            options: [
              { id: 'w7s1-step1-o1', label: 'รวมการบันทึกสถานะผ่าน Progress Core Service เดียวเป็น Source of Truth และแยก AI Service Adapter กลางพร้อม schema validation', why: 'ลด coupling ใน [w7s1-e1], คุม AI ตาม [w7s1-e2] และลดการแก้ซ้ำซ้อนใน [w7s1-e3]', score: 2 },
              { id: 'w7s1-step1-o2', label: 'ปล่อยให้แต่ละเกมบันทึกเองต่อแต่เขียนเอกสารเตือนไว้', why: 'ไม่แก้โครงสร้าง coupling ใน [w7s1-e1] และยังต้องแก้ 5 จุดตาม [w7s1-e3]', score: 1 },
              { id: 'w7s1-step1-o3', label: 'รวมโค้ดทุกเกมและ AI เข้าเป็นไฟล์เดียวขนาดใหญ่', why: 'ทำให้ cohesion ต่ำและ coupling สูงยิ่งกว่าเดิม ขัดกับ [w7s1-e3]', score: 0 }
            ],
            bestId: 'w7s1-step1-o1'
          },
          {
            id: 'w7s1-step2',
            prompt: 'ใน Sequence Diagram เมื่อเกมส่งคำขอ AI Hint แล้ว AI Adapter เกิด Timeout ควรเกิดลำดับใด?',
            options: [
              { id: 'w7s1-step2-o1', label: 'AI Adapter ตรวจ timeout → คืนค่า fallback hint ตามกฎที่กำหนด + log เหตุการณ์ → Progress Core ยังทำงานและบันทึกผลเกมได้ปกติ', why: 'แยกความล้มเหลวของ AI ใน [w7s1-e2] ไม่ให้ลามไปกระทบการบันทึกหลักใน [w7s1-e1]', score: 2 },
              { id: 'w7s1-step2-o2', label: 'บล็อกหน้าเกมค้างไว้จนกว่า AI จะตอบและยกเลิกการบันทึกคะแนน', why: 'ทำให้เกมหลักพังตาม AI ขัดกับหลักการแยกขอบเขตจาก [w7s1-e2]', score: 0 },
              { id: 'w7s1-step2-o3', label: 'ลองเรียก AI ซ้ำไม่จำกัดจำนวนครั้งใน loop', why: 'เสี่ยงค้างและเพิ่มภาระระบบโดยไม่จัดการ fallback ตาม [w7s1-e2]', score: 1 }
            ],
            bestId: 'w7s1-step2-o1'
          },
          {
            id: 'w7s1-step3',
            prompt: 'ใน ADR-001 ควรระบุข้อแลกเปลี่ยน (Trade-offs) ของการเพิ่ม Progress Core + AI Adapter อย่างไร?',
            options: [
              { id: 'w7s1-step3-o1', label: 'เพิ่มโครงสร้างกลางและสัญญา interface ที่ทุกเกมต้องทำตามในช่วงแรก แต่ลดความซ้ำซ้อน บังคับใช้ Source of Truth เดียว และสลับโมเดล AI ได้ปลอดภัย', why: 'สะท้อนทั้งต้นทุนระยะสั้นและผลดีต่อ [w7s1-e1]–[w7s1-e3] อย่างตรงไปตรงมา', score: 2 },
              { id: 'w7s1-step3-o2', label: 'ระบุว่าไม่มีข้อเสียหรือต้นทุนใด ๆ เลย', why: 'ADR ที่ดีต้องบันทึกข้อแลกเปลี่ยนและข้อจำกัดอย่างซื่อสัตย์ต่อ [w7s1-e3]', score: 1 },
              { id: 'w7s1-step3-o3', label: 'ไม่ต้องเขียน ADR เพราะเปลี่ยนโค้ดไปแล้ว', why: 'ทำให้ทีมรุ่นหลังไม่รู้เหตุผลการตัดสินใจเกี่ยวกับ [w7s1-e1]–[w7s1-e2]', score: 0 }
            ],
            bestId: 'w7s1-step3-o1'
          }
        ]
      },
      {
        id: 'w7s2',
        title: 'AI Document Classifier: ป้องกัน Model Output เขียนทับสถานะราชการ',
        brief: 'ระบบคัดแยกคำร้องนักศึกษาใช้ LLM แยกประเภทคำร้องและส่งต่อไปยังงานทะเบียนโดยตรง พบกรณี LLM คืน JSON ผิดรูปทำให้คำร้องหายจากระบบ',
        evidence: [
          { id: 'w7s2-e1', label: 'Error Log', text: 'LLM คืนข้อความอิสระแทน JSON 4% ของคำร้อง ทำให้ parser ล้มเหลวและไม่สร้าง ticket' },
          { id: 'w7s2-e2', label: 'Architecture Map', text: 'LLM เชื่อมตรงกับฐานข้อมูลคำร้องโดยไม่มีตัวกลางตรวจ schema หรือคิวรอตรวจ' },
          { id: 'w7s2-e3', label: 'Policy Rule', text: 'คำร้องทุกฉบับต้องไม่สูญหายและต้องมีเลขรับคำร้องอ้างอิงก่อนการคัดแยกด้วย AI' }
        ],
        steps: [
          {
            id: 'w7s2-step1',
            prompt: 'ควรวางลำดับการไหลของข้อมูล (Data Flow) ใหม่ให้สอดคล้องกับ [w7s2-e3] อย่างไร?',
            options: [
              { id: 'w7s2-step1-o1', label: 'บันทึกคำร้องลง Authoritative Intake Store พร้อมออกเลขรับก่อน → ส่งผ่าน AI Adapter ที่มี Schema Validator → หาก invalid ส่งเข้า Manual Triage Queue', why: 'รับประกันคำร้องไม่หายตาม [w7s2-e3] และกันปัญหา JSON พังใน [w7s2-e1]–[w7s2-e2]', score: 2 },
              { id: 'w7s2-step1-o2', label: 'ให้ LLM คัดแยกให้เสร็จก่อนค่อยบันทึกคำร้องลงฐานข้อมูล', why: 'หาก parser พังแบบ [w7s2-e1] คำร้องจะหายทันที ขัดกับ [w7s2-e3]', score: 0 },
              { id: 'w7s2-step1-o3', label: 'แก้ prompt ขอให้ LLM ตอบเป็น JSON เท่านั้นโดยไม่เพิ่ม validator', why: 'ช่วยลดโอกาสเกิด [w7s2-e1] บ้างแต่ยังไม่รับประกัน 100% ตาม [w7s2-e2]–[w7s2-e3]', score: 1 }
            ],
            bestId: 'w7s2-step1-o1'
          },
          {
            id: 'w7s2-step2',
            prompt: 'ใน Component Diagram หน้าที่ของ “AI Service Adapter” ควรครอบคลุมอะไรบ้าง?',
            options: [
              { id: 'w7s2-step2-o1', label: 'Timeout control, JSON schema validation, confidence check, mapping ผลลัพธ์ และส่ง fallback status เมื่อผิดสัญญา', why: 'จำกัดความไม่แน่นอนของ LLM ใน [w7s2-e1]–[w7s2-e2] ให้อยู่ภายในขอบเขต Adapter', score: 2 },
              { id: 'w7s2-step2-o2', label: 'อนุมัติคำร้องและออกเกรดให้นักศึกษาโดยอัตโนมัติ', why: 'เกินขอบเขตหน้าที่และละเมิด [w7s2-e3]', score: 0 },
              { id: 'w7s2-step2-o3', label: 'ส่งต่อข้อความดิบจาก LLM ลงฐานข้อมูลตรง ๆ', why: 'ไม่แก้ปัญหา JSON ผิดรูปใน [w7s2-e1]', score: 1 }
            ],
            bestId: 'w7s2-step2-o1'
          },
          {
            id: 'w7s2-step3',
            prompt: 'ข้อใดคือหลักฐานเชิงสถาปัตยกรรมที่ยืนยันว่าออกแบบถูกต้องก่อนเขียนโค้ด?',
            options: [
              { id: 'w7s2-step3-o1', label: 'Component Diagram + Sequence Diagram (รวมเส้นทาง invalid JSON) + ADR ระบุเหตุผลแยก Intake Store จาก AI Adapter', why: 'ครอบคลุมทั้ง 4 มุมมองหลักและแก้ปัญหา [w7s2-e1]–[w7s2-e3] อย่างตรวจสอบได้', score: 2 },
              { id: 'w7s2-step3-o2', label: 'ตัวอย่างคำตอบสวย ๆ ของ LLM จำนวน 3 ข้อ', why: 'ไม่พิสูจน์การรับมือเคสพังใน [w7s2-e1] และ [w7s2-e3]', score: 1 },
              { id: 'w7s2-step3-o3', label: 'สไลด์อธิบายแนวคิดโดยไม่มีแผนภาพการไหลข้อมูล', why: 'ไม่เห็นจุดควบคุมระหว่าง Intake Store กับ AI ใน [w7s2-e2]', score: 0 }
            ],
            bestId: 'w7s2-step3-o1'
          }
        ]
      }
    ],
    reflection: {
      prompt: 'สะท้อนคิด 3 ประโยค (Exit Ticket — บทที่ 4 ตอนที่ 1) เกี่ยวกับการออกแบบสถาปัตยกรรม การแยก AI Adapter และ ADR',
      achievedPrompt: '1. สิ่งที่ทำได้แล้ว: ฉันสามารถแยก AI Service Adapter ออกจาก Core Logic และเขียน ADR ได้อย่างไร?',
      evidencePrompt: '2. หลักฐานที่ใช้ยืนยัน: ฉันใช้แผนภาพหรือข้อแลกเปลี่ยนใดใน ADR เพื่อยืนยันการออกแบบ?',
      uncertaintyPrompt: '3. ประเด็นที่ยังไม่มั่นใจ / ข้อจำกัด: มุมมองแบบจำลองใด (Context/Sequence/Component/Behavioral) ที่ยังต้องการตัวอย่างเพิ่มเติม?'
    }
  },
  {
    id: 'w8',
    week: 8,
    chapter: 'บทที่ 4 (ตอนที่ 2): เส้นทางความล้มเหลวของ AI และการสร้างต้นแบบ 3 สถานะ',
    clos: ['CLO3', 'CLO6'],
    title: 'ออกแบบเส้นทางล้มเหลว (Fallback) และสร้างต้นแบบ AI อย่างน้อย 3 สถานะ',
    artifact: 'แผนเส้นทางความล้มเหลว + บันทึกการทดลองต้นแบบ 3 สถานะและผลการปรับปรุง',
    summary: 'ออกแบบเส้นทางการทำงานเมื่อ AI เกิด Timeout, Low Confidence หรือ Invalid Output สร้างและทดลองต้นแบบระบบ AI อย่างน้อย 3 สถานะ (ก่อนเริ่ม, ระหว่างประมวลผล, ความมั่นใจต่ำ/Fallback) แยกต้นแบบทดลองแล้วทิ้งออกจากต้นแบบพัฒนาต่อยอด และคุม Technical Debt',
    obeWeek: 'สัปดาห์ที่ 9 ในแผน CRU-OBE3 16 สัปดาห์ (สัปดาห์ที่ 8 ของภาคการศึกษาคือสอบกลางภาค)',
    quiz: {
      passScore: 3,
      questions: [
        {
          id: 'w8-q1',
          prompt: 'ต้นแบบระบบ AI ที่ดีตามแนวปฏิบัติบทที่ 4.19 ควรแสดงอย่างน้อย 3 สถานะใดให้ผู้สวมบทบาทผู้ใช้ทดลอง?',
          options: [
            'หน้าล็อกอิน – หน้าชำระเงิน – หน้าออกจากระบบ',
            'สถานะก่อนเริ่ม (Ready/Input) – สถานะระหว่างประมวลผล (Loading/Pending) – สถานะความมั่นใจต่ำหรือเกิดความล้มเหลว (Low-Confidence/Fallback)',
            'โหมดสว่าง – โหมดมืด – โหมดประหยัดแบต',
            'หน้าแรก – หน้าเกี่ยวกับเรา – หน้าติดต่อ'
          ],
          correctIndex: 1,
          explain: 'บทที่ 4.13 และ 4.19 กำหนดให้ต้นแบบ AI แสดงอย่างน้อย 3 สถานะรวมกรณีความมั่นใจต่ำ/Fallback เพื่อให้ผู้ใช้ทดลองรับมือสถานการณ์จริง'
        },
        {
          id: 'w8-q2',
          prompt: 'เหตุใดบทที่ 4.15 จึงเตือนว่าไม่ควรนำ “ต้นแบบทดลองแล้วเลิกใช้ (Throwaway Prototype)” ขึ้นใช้งานจริง (Production) โดยอัตโนมัติ?',
          options: [
            'เพราะต้นแบบทดลองสร้างเพื่อเรียนรู้และลดความไม่แน่นอนเร็ว ๆ มักละเลยความปลอดภัย การจัดการความผิดพลาด ชุดทดสอบ และสร้างหนี้ทางเทคนิคสูง',
            'เพราะต้นแบบทดลองใช้ภาษาที่รันบนเว็บไม่ได้',
            'เพราะผู้ใช้ไม่ชอบเห็นต้นแบบ',
            'เพราะต้นแบบทดลองไม่สามารถให้ feedback ได้'
          ],
          correctIndex: 0,
          explain: 'ภาคผนวก ก.4 และบทที่ 4.15 ระบุว่าต้นแบบใช้เพื่อเรียนรู้และลดความไม่แน่นอน ไม่ถือว่าพร้อมเป็นส่วนหนึ่งของระบบใช้งานจริงโดยอัตโนมัติ'
        },
        {
          id: 'w8-q3',
          prompt: 'เมื่อบริการ AI ส่งผลลัพธ์ที่มีความมั่นใจต่ำกว่าเกณฑ์ (Low Confidence) พฤติกรรมที่เหมาะสมของระบบคือข้อใด?',
          options: [
            'แสดงผลลัพธ์นั้นด้วยความมั่นใจเต็มที่เหมือนปกติเพื่อไม่ให้ผู้ใช้ตกใจ',
            'แจ้งความไม่แน่นอนอย่างโปร่งใส เปลี่ยนไปใช้เส้นทางทำงานสำรอง (Fallback) หรือส่งต่อให้มนุษย์ตรวจสอบ พร้อมบันทึก log',
            'ค้างหน้าจอไว้เฉย ๆ โดยไม่แจ้งข้อความใด ๆ',
            'สุ่มคำตอบใหม่จนกว่าจะดูเหมือนมั่นใจ'
          ],
          correctIndex: 1,
          explain: 'บทที่ 4.13 เน้น Graceful Degradation และการสื่อสารความไม่แน่นอนอย่างโปร่งใสพร้อมเส้นทางสำรอง'
        },
        {
          id: 'w8-q4',
          prompt: 'ข้อใดช่วยควบคุมหนี้ทางเทคนิค (Technical Debt) ระหว่างการสร้างต้นแบบได้ดีที่สุด?',
          options: [
            'ซ่อนทางลัดทั้งหมดไว้ไม่ให้ใครรู้',
            'ระบุชัดว่าส่วนใดเป็น Throwaway Mock ส่วนใดจะพัฒนาต่อ บันทึกสมมติฐานและรายการที่ต้องปรับโครงสร้างก่อนขึ้น Production',
            'ห้ามสร้างต้นแบบใด ๆ เลย',
            'คัดลอกโค้ดซ้ำหลายชุดโดยไม่ต้องทำเอกสาร'
          ],
          correctIndex: 1,
          explain: 'บทที่ 4.15–4.16 ให้แยกขอบเขตต้นแบบและบันทึก Technical Debt อย่างโปร่งใสเพื่อให้วางแผนชำระคืนได้'
        }
      ]
    },
    fields: [
      { id: 'failurePaths', label: 'ตารางเส้นทางความล้มเหลวของ AI (Timeout / Low Confidence / Invalid Output)', help: 'ระบุอาการ วิธีตรวจจับ พฤติกรรม Fallback และข้อความที่สื่อสารกับผู้ใช้' },
      { id: 'prototypeStates', label: 'ออกแบบต้นแบบ 3 สถานะ (ก่อนเริ่ม / กำลังประมวลผล / Fallback)', help: 'อธิบาย UI และสถานะข้อมูลทั้ง 3 สถานะ พร้อมแยก Throwaway vs Evolutionary' },
      { id: 'userTest', label: 'ผลการทดลองกับผู้สวมบทบาทผู้ใช้และการปรับปรุง + Technical Debt', help: 'สรุปข้อค้นพบจากการทดลอง สิ่งที่ปรับปรุง และรายการ Technical Debt ที่ต้องจัดการต่อ' }
    ],
    scenarios: [
      {
        id: 'w8s1',
        title: 'HeroHealth Prototype: เด็กสับสนเมื่อ AI ตรวจท่าออกกำลังกายไม่ชัด',
        brief: 'ทีมทำต้นแบบ AI นับท่าออกกำลังกายผ่านกล้องมือถือ แต่เวลาแสงน้อยหรือกล้องเบลอ โมเดลให้คะแนนสุ่มและหน้าจอไม่บอกสถานะว่ากำลังประมวลผลหรือตรวจไม่ชัด',
        evidence: [
          { id: 'w8s1-e1', label: 'Usability Log', text: 'ผู้ทดลอง 6/10 คนคิดว่าแอปค้างเพราะไม่มีสถานะระหว่างประมวลผล (Processing State)' },
          { id: 'w8s1-e2', label: 'Model Trace', text: 'เมื่อแสงน้อย confidence ตกลงต่ำกว่า 0.45 แต่ UI ยังแสดง “ท่าถูกต้อง!” ต่อไป' },
          { id: 'w8s1-e3', label: 'Code Note', text: 'โค้ดต้นแบบ hardcode ค่า threshold และข้ามการตรวจสิทธิ์กล้อง (throwaway hack)' }
        ],
        steps: [
          {
            id: 'w8s1-step1',
            prompt: 'ควรเพิ่มสถานะใดในต้นแบบเพื่อแก้ปัญหาทั้ง [w8s1-e1] และ [w8s1-e2]?',
            options: [
              { id: 'w8s1-step1-o1', label: 'เพิ่มทั้ง 3 สถานะชัดเจน: พร้อมเริ่ม (ตรวจแสง/กล้อง), กำลังประมวลผล (ตัวชี้วัดสด), และความมั่นใจต่ำ (<0.60 แจ้งให้ปรับแสงหรือสลับโหมดนับด้วยตนเอง)', why: 'แก้ปัญหาผู้ใช้คิดว่าแอปค้างใน [w8s1-e1] และหยุดการให้ผลผิดเมื่อแสงน้อยใน [w8s1-e2]', score: 2 },
              { id: 'w8s1-step1-o2', label: 'ปิดการแสดงข้อความทั้งหมดให้มีแค่ตัวเลขคะแนน', why: 'ไม่แก้ปัญหาทั้ง [w8s1-e1] และ [w8s1-e2]', score: 0 },
              { id: 'w8s1-step1-o3', label: 'เพิ่มเฉพาะแถบหมุนโหลดแต่ยังแสดง “ท่าถูกต้อง!” ตอน confidence ต่ำ', why: 'แก้แค่ [w8s1-e1] แต่ยังปล่อยให้เกิดผลลวงตาม [w8s1-e2]', score: 1 }
            ],
            bestId: 'w8s1-step1-o1'
          },
          {
            id: 'w8s1-step2',
            prompt: 'ควรจัดการโค้ดต้นแบบใน [w8s1-e3] อย่างไรหลังทดลองกับผู้สวมบทบาทผู้ใช้เสร็จ?',
            options: [
              { id: 'w8s1-step2-o1', label: 'ระบุว่าเป็น Throwaway Prototype บันทึกรายการ Technical Debt (threshold config, camera permission guard) และออกแบบใหม่บนสถาปัตยกรรมจริงก่อนขึ้นห้องเรียน', why: 'ปฏิบัติตามหลักแยกต้นแบบทดลองและคุมหนี้ทางเทคนิคจาก [w8s1-e3]', score: 2 },
              { id: 'w8s1-step2-o2', label: 'นำโค้ดต้นแบบขึ้นใช้งานจริงทันทีเพื่อประหยัดเวลา', why: 'นำจุดอ่อนเรื่องสิทธิ์กล้องและ hardcode ใน [w8s1-e3] ขึ้น production โดยตรง', score: 0 },
              { id: 'w8s1-step2-o3', label: 'ลบบันทึกการทดลองทิ้งทั้งหมดแล้วเริ่มเดาใหม่', why: 'เสียบทเรียนมีค่าจาก [w8s1-e1]–[w8s1-e2]', score: 1 }
            ],
            bestId: 'w8s1-step2-o1'
          },
          {
            id: 'w8s1-step3',
            prompt: 'เมื่อทดสอบต้นแบบรอบปรับปรุงกับผู้สวมบทบาทผู้ใช้ เกณฑ์ใดยืนยันว่าออกแบบ Fallback สำเร็จ?',
            options: [
              { id: 'w8s1-step3-o1', label: 'ผู้ทดลองเข้าใจทั้ง 3 สถานะ รู้ตัวเมื่อ AI ไม่มั่นใจ และทำภารกิจต่อได้ผ่านโหมดสำรองโดยไม่ติดค้าง', why: 'ตรวจสอบตรงตามปัญหาใน [w8s1-e1] และ [w8s1-e2]', score: 2 },
              { id: 'w8s1-step3-o2', label: 'ทดสอบเฉพาะในห้องที่ไฟสว่างจ้าเท่านั้น', why: 'หลีกเลี่ยงกรณีความล้มเหลวที่พบจริงใน [w8s1-e2]', score: 1 },
              { id: 'w8s1-step3-o3', label: 'วัดเฉพาะขนาดไฟล์รูปภาพของหน้าจอ', why: 'ไม่เกี่ยวข้องกับประสบการณ์ 3 สถานะใน [w8s1-e1]–[w8s1-e2]', score: 0 }
            ],
            bestId: 'w8s1-step3-o1'
          }
        ]
      },
      {
        id: 'w8s2',
        title: 'Campus AI Helpdesk: ต้นแบบแชตเมื่อบริการ AI ล่มหรือช้า',
        brief: 'ต้นแบบเว็บช่วยตอบคำถามนักศึกษาเรียก API ภายนอกที่มีบางช่วงตอบช้าเกิน 10 วินาที หรือส่งข้อมูลว่างกลับมา ทำให้หน้าต่างแชตเงียบหายไป',
        evidence: [
          { id: 'w8s2-e1', label: 'Latency Test', text: '15% ของคำขอใช้เวลานานกว่า 10 วินาทีและเกิด HTTP 504 Timeout' },
          { id: 'w8s2-e2', label: 'Payload Check', text: 'บางคำขอคืน empty text หรือ citation ว่างเปล่า (Invalid Output)' },
          { id: 'w8s2-e3', label: 'User Feedback', text: 'นักศึกษาไม่รู้ว่าต้องรอต่อหรือกดส่งใหม่ และไม่รู้ลิงก์ติดต่อเจ้าหน้าที่' }
        ],
        steps: [
          {
            id: 'w8s2-step1',
            prompt: 'ควรออกแบบ Timeout และ Invalid Output Path สำหรับต้นแบบนี้อย่างไร?',
            options: [
              { id: 'w8s2-step1-o1', label: 'ตั้ง timeout 6 วินาที แสดงสถานะ “กำลังค้นหาคำตอบ” ระหว่างรอ และเมื่อ timeout/invalid output ให้แสดงคำตอบ FAQ แบบค้นหาคีย์เวิร์ดพร้อมปุ่มติดต่อเจ้าหน้าที่', why: 'จัดการครบทั้ง [w8s2-e1], [w8s2-e2] และ [w8s2-e3]', score: 2 },
              { id: 'w8s2-step1-o2', label: 'ปล่อยให้รอไปเรื่อย ๆ จนเบราว์เซอร์ตัดเอง', why: 'ทำให้นักศึกษาสับสนตาม [w8s2-e1] และ [w8s2-e3]', score: 0 },
              { id: 'w8s2-step1-o3', label: 'แสดงข้อความ “Error 504” สีแดงโดยไม่มีทางออกอื่น', why: 'บอกได้ว่าเกิด error ตาม [w8s2-e1] แต่ยังไม่มี fallback ให้ผู้ใช้ตาม [w8s2-e3]', score: 1 }
            ],
            bestId: 'w8s2-step1-o1'
          },
          {
            id: 'w8s2-step2',
            prompt: 'หาก AI ตอบคำถามได้แต่ไม่มี citation อ้างอิงตาม [w8s2-e2] ต้นแบบควรทำอย่างไร?',
            options: [
              { id: 'w8s2-step2-o1', label: 'จัดเป็น Invalid/Low-Confidence Output แสดงป้าย “ยังไม่ยืนยันจากประกาศทางการ” และเปิดช่องทางตรวจสอบกับเจ้าหน้าที่', why: 'ป้องกันการเชื่อข้อมูลไร้แหล่งอ้างอิงตาม [w8s2-e2] และช่วยผู้ใช้ตาม [w8s2-e3]', score: 2 },
              { id: 'w8s2-step2-o2', label: 'แต่งชื่อเอกสารอ้างอิงปลอมใส่เข้าไปให้ดูน่าเชื่อถือ', why: 'สร้างข้อมูลเท็จและเป็นอันตรายต่อผู้ใช้ ขัดกับ [w8s2-e2]', score: 0 },
              { id: 'w8s2-step2-o3', label: 'แสดงคำตอบตามปกติโดยไม่ต้องแจ้งเตือนใด ๆ', why: 'ไม่แยกผลที่ขาดหลักฐานตาม [w8s2-e2]', score: 1 }
            ],
            bestId: 'w8s2-step2-o1'
          },
          {
            id: 'w8s2-step3',
            prompt: 'ข้อใดควรบันทึกในรายงานผลการทดลองต้นแบบก่อนส่งต่อให้ขั้นพัฒนาจริง?',
            options: [
              { id: 'w8s2-step3-o1', label: 'ผลทดสอบครบทั้ง 3 สถานะ (ปกติ/กำลังโหลด/timeout-invalid), เวลาตอบสนองที่ผู้ใช้รับได้, ข้อความที่แก้แล้ว และรายการหนี้ทางเทคนิคของต้นแบบ', why: 'เชื่อมหลักฐานการทดลองครบทั้ง [w8s2-e1]–[w8s2-e3]', score: 2 },
              { id: 'w8s2-step3-o2', label: 'บันทึกเฉพาะคำชมของผู้ทดลอง 2 คนแรก', why: 'ไม่สะท้อนความล้มเหลวที่ต้องแก้ใน [w8s2-e1]–[w8s2-e2]', score: 0 },
              { id: 'w8s2-step3-o3', label: 'บันทึกแค่ภาพหน้าจอสถานะปกติ', why: 'ไม่แสดงหลักฐานการทดสอบสถานะ fallback ตาม [w8s2-e1]–[w8s2-e3]', score: 1 }
            ],
            bestId: 'w8s2-step3-o1'
          }
        ]
      }
    ],
    reflection: {
      prompt: 'สะท้อนคิด 3 ประโยค (Exit Ticket — บทที่ 4 ตอนที่ 2) เกี่ยวกับเส้นทางความล้มเหลวและการสร้างต้นแบบ 3 สถานะ',
      achievedPrompt: '1. สิ่งที่ทำได้แล้ว: ฉันสามารถออกแบบ Fallback Path และต้นแบบ AI 3 สถานะเพื่อลดความไม่แน่นอนได้อย่างไร?',
      evidencePrompt: '2. หลักฐานที่ใช้ยืนยัน: ผลจากการทดลองต้นแบบหรือการแยก Throwaway vs Evolutionary ใดที่ยืนยันการปรับปรุง?',
      uncertaintyPrompt: '3. ประเด็นที่ยังไม่มั่นใจ / ข้อจำกัด: มีกรณีความล้มเหลวของ AI แบบใดที่ยังกังวลว่าจะจัดการในต้นแบบได้ไม่ครบ?'
    }
  },
  {
    id: 'w9',
    week: 9,
    chapter: 'บทที่ 5 (ตอนที่ 1): การทวนสอบ การตรวจสอบความตรง และการออกแบบกรณีทดสอบ AI',
    clos: ['CLO5', 'CLO6'],
    title: 'Verification vs Validation, Test Oracle, EP/BVA, State & AI Testing',
    artifact: 'แผนทดสอบและตารางกรณีทดสอบ (EP/BVA/State/AI Fallback เชื่อม RTM)',
    summary: 'แยก Verification ออกจาก Validation กำหนด Test Oracle จากข้อกำหนด ใช้พีระมิดการทดสอบ ออกแบบกรณีทดสอบด้วย Equivalence Partitioning (EP), Boundary Value Analysis (BVA), State-Based Testing และ Metamorphic / Confidence-Fallback Testing',
    obeWeek: 'สัปดาห์ที่ 10 (CRU-OBE3)',
    quiz: {
      passScore: 3,
      questions: [
        {
          id: 'w9-q1',
          prompt: 'ความแตกต่างระหว่าง Verification (การทวนสอบ) กับ Validation (การตรวจสอบความตรงตามความต้องการ) ในบทที่ 5.2 คือข้อใด?',
          options: [
            'Verification ตรวจว่า “สร้างระบบถูกต้องตามข้อกำหนดหรือไม่” ส่วน Validation ตรวจว่า “สร้างระบบที่ถูกต้องตรงกับความต้องการใช้งานจริงของผู้ใช้หรือไม่”',
            'Verification ทำโดยผู้ใช้เท่านั้น ส่วน Validation ทำโดยคอมไพเลอร์',
            'ทั้งสองคำมีความหมายเหมือนกันทุกประการ',
            'Verification ใช้เฉพาะกับโมเดล AI เท่านั้น'
          ],
          correctIndex: 0,
          explain: 'บทที่ 5.2 สรุปชัดเจน: Verification = Are we building the product right? และ Validation = Are we building the right product?'
        },
        {
          id: 'w9-q2',
          prompt: 'หากข้อกำหนดระบุว่า “คะแนน 0–59 = RETRY, คะแนน 60–100 = PASS, นอกช่วงถือเป็น Invalid” ค่าทดสอบตาม Boundary Value Analysis (BVA) ที่สำคัญที่สุดคือชุดใด?',
          options: [
            '25, 50, 75',
            '-1, 0, 59, 60, 100, 101',
            '10, 20, 30, 40',
            '80, 85, 90'
          ],
          correctIndex: 1,
          explain: 'บทที่ 5.8 ใช้ BVA ทดสอบที่จุดขอบและติดขอบทุกช่วง ได้แก่ -1, 0 (ขอบล่าง), 59, 60 (จุดตัดเกณฑ์ผ่าน), 100, 101 (ขอบบน)'
        },
        {
          id: 'w9-q3',
          prompt: 'Metamorphic Testing ในการทดสอบระบบ AI (บทที่ 5.18) มีประโยชน์อย่างไรเมื่อไม่มีเฉลยคำตอบตายตัว (Oracle Problem)?',
          options: [
            'ตรวจสอบความสัมพันธ์ที่ควรคงเดิมหรือเปลี่ยนอย่างมีเหตุผลของผลลัพธ์เมื่อปรับข้อมูลนำเข้าอย่างมีระบบ (เช่น เปลี่ยนชื่อเฉพาะหรือเพิ่มเว้นวรรคแล้วผลจัดกลุ่มควรคงเดิม)',
            'ไม่ต้องตรวจสอบผลลัพธ์เลย',
            'ใช้เพื่อเพิ่มจำนวนพารามิเตอร์ของโมเดล',
            'ใช้สำหรับวัดความสว่างหน้าจอเท่านั้น'
          ],
          correctIndex: 0,
          explain: 'บทที่ 5.18 ใช้ Metamorphic Relation ช่วยสร้าง Test Oracle สำหรับระบบ AI ที่ไม่มีคำตอบเดี่ยวตายตัว'
        },
        {
          id: 'w9-q4',
          prompt: 'Test Oracle ที่ถูกต้องในบทที่ 5.6 และ 5.25 ควรมีที่มาจากสิ่งใด?',
          options: [
            'คัดลอกสูตรจากฟังก์ชันที่กำลังทดสอบมาตรวจตัวเอง',
            'อ้างอิงจากข้อกำหนดและเกณฑ์การยอมรับที่ตกลงไว้ล่วงหน้าอย่างเป็นอิสระจากโค้ดที่ทดสอบ',
            'คาดเดาจากผลรันรอบแรกของโปรแกรม',
            'ดูจากจำนวนบรรทัดของโค้ด'
          ],
          correctIndex: 1,
          explain: 'Test Oracle ต้องมาจากข้อกำหนดที่ตกลงไว้ก่อน หากใช้ตรรกะเดียวกับโค้ดที่ทดสอบ บั๊กในโค้ดจะถูกซ่อนไม่พบ'
        }
      ]
    },
    fields: [
      { id: 'oracle', label: 'Test Plan, ระดับการทดสอบ และ Test Oracle', help: 'ระบุความเสี่ยงหลัก ระดับการทดสอบ (Unit/Integration/System/Acceptance) และที่มาของ Test Oracle' },
      { id: 'cases', label: 'ชุดกรณีทดสอบ EP, BVA และ State-Based', help: 'ระบุ Test ID, Input, Expected Output และลิงก์กลับไปยัง Req ID ใน RTM (รวมกรณีปกติ/ผิดช่วง/เปลี่ยนสถานะ)' },
      { id: 'aiTests', label: 'กรณีทดสอบสำหรับองค์ประกอบ AI (Data / Metamorphic / Fallback)', help: 'ระบุการตรวจคุณภาพข้อมูล คุณสมบัติ Metamorphic และเงื่อนไข Low Confidence/Fallback' }
    ],
    scenarios: [
      {
        id: 'w9s1',
        title: 'HeroHealth: ออกแบบชุดทดสอบเกณฑ์ผ่านและสถานะปลดล็อก',
        brief: 'ทีมเขียน Unit Test เฉพาะกรณีคะแนน 80 ผ่านแล้วมั่นใจว่าระบบพร้อม แต่พอใช้จริงพบว่านักเรียนที่ได้คะแนน 60 ถูกบังคับเล่นซ้ำ และเมื่อเน็ตหลุดระหว่างบันทึกสถานะกลับค้าง',
        evidence: [
          { id: 'w9s1-e1', label: 'Spec Rule', text: 'ข้อกำหนด: 0–59 = RETRY, 60–100 = PASS, นอกช่วงต้องปฏิเสธ (ValueError)' },
          { id: 'w9s1-e2', label: 'Existing Tests', text: 'มี Unit Test เพียง 2 เคสคือ score=40 และ score=80 ไม่มี BVA หรือ State Transition Test' },
          { id: 'w9s1-e3', label: 'State Spec', text: 'สถานะต้องเปลี่ยนเป็น Locked → Available → Pending-Save → Completed ตามลำดับเท่านั้น' }
        ],
        steps: [
          {
            id: 'w9s1-step1',
            prompt: 'ชุดกรณีทดสอบใดที่ออกแบบตาม EP + BVA แล้วจะจับบั๊กคะแนน 60 และค่าผิดช่วงได้ทันที?',
            options: [
              { id: 'w9s1-step1-o1', label: 'เพิ่มค่าขอบเขต -1, 0, 59, 60, 100, 101 พร้อม Test Oracle ที่อ้างอิงจาก [w9s1-e1] โดยตรง', why: 'อุดช่องโหว่ของ [w9s1-e2] และตรวจจุดตัด 59/60 รวมถึงช่วงผิดกฎใน [w9s1-e1] ได้ครบ', score: 2 },
              { id: 'w9s1-step1-o2', label: 'เพิ่มเคส score=30, 50, 70, 90', why: 'อยู่กลางกลุ่มสมมูลทั้งหมด จึงยังพลาดจุดขอบ 60 และ -1/101 ใน [w9s1-e1]', score: 1 },
              { id: 'w9s1-step1-o3', label: 'รันเคส score=80 ซ้ำ 100 ครั้ง', why: 'ไม่ได้เพิ่มความครอบคลุมขอบเขตจาก [w9s1-e2]', score: 0 }
            ],
            bestId: 'w9s1-step1-o1'
          },
          {
            id: 'w9s1-step2',
            prompt: 'ควรออกแบบ State-Based Test อย่างไรให้สอดคล้องกับ [w9s1-e3]?',
            options: [
              { id: 'w9s1-step2-o1', label: 'ทดสอบทั้งการเปลี่ยนสถานะที่ถูกต้องและเส้นทางต้องห้าม เช่น ปฏิเสธการข้ามจาก Locked ไป Completed หรือการค้าง Pending-Save เมื่อ save ล้มเหลว', why: 'ทวนสอบ invariant ของสถานะตาม [w9s1-e3] ได้ทั้ง positive และ negative transition', score: 2 },
              { id: 'w9s1-step2-o2', label: 'ตรวจเฉพาะสีของปุ่มสถานะบน CSS', why: 'ไม่ทดสอบกฎการเปลี่ยนสถานะใน [w9s1-e3]', score: 0 },
              { id: 'w9s1-step2-o3', label: 'ทดสอบเฉพาะเส้นทางปกติ Available → Completed', why: 'ไม่ตรวจเส้นทางล้มเหลว Pending-Save และเส้นทางต้องห้ามใน [w9s1-e3]', score: 1 }
            ],
            bestId: 'w9s1-step2-o1'
          },
          {
            id: 'w9s1-step3',
            prompt: 'หากโค้ดผ่าน Unit Test 95% coverage แต่ยังไม่มี Integration/Acceptance Test ตามพีระมิดการทดสอบ จะสรุปว่าระบบพร้อมได้หรือไม่?',
            options: [
              { id: 'w9s1-step3-o1', label: 'ไม่ได้ เพราะ Code Coverage สูงไม่ได้ยืนยันการเชื่อมต่อบันทึกข้อมูล ขอบเขตสถานะ [w9s1-e3] หรือความตรงตามภารกิจผู้ใช้ (Validation)', why: 'ตรงหลักบทที่ 5.3–5.5 และอุดช่องว่างใน [w9s1-e2]–[w9s1-e3]', score: 2 },
              { id: 'w9s1-step3-o2', label: 'ได้ทันทีเพราะ 95% สูงกว่าเกณฑ์มาตรฐานแล้ว', why: 'เข้าใจผิดว่า code coverage แทน integration/validation ได้ ขัดกับ [w9s1-e2]–[w9s1-e3]', score: 0 },
              { id: 'w9s1-step3-o3', label: 'ต้องทำให้ coverage ถึง 100% ก่อนจึงค่อยคิดเรื่อง integration', why: 'coverage 100% ใน unit ยังไม่ตรวจรอยต่อระหว่างโมดูลใน [w9s1-e3]', score: 1 }
            ],
            bestId: 'w9s1-step3-o1'
          }
        ]
      },
      {
        id: 'w9s2',
        title: 'AI Feedback Scorer: ทดสอบความคงที่แบบ Metamorphic และเกณฑ์ Fallback',
        brief: 'ระบบ AI ให้ข้อเสนอแนะเรียงความภาษาไทยทำงานได้ดีกับตัวอย่างสะอาด แต่เมื่อนักศึกษาใส่เว้นวรรคเพิ่มหรือพิมพ์ชื่อคนต่างกัน คะแนนกลับแกว่งมาก',
        evidence: [
          { id: 'w9s2-e1', label: 'Metamorphic Probe', text: 'เปลี่ยนเฉพาะชื่อตัวละครหรือเพิ่มช่องว่างแล้วคะแนนแกว่งจาก 82 เหลือ 54' },
          { id: 'w9s2-e2', label: 'Confidence Rule', text: 'ข้อกำหนดระบุ: หาก confidence < 0.75 ต้องส่งต่อผู้สอนแทนการประกาศคะแนนอัตโนมัติ' },
          { id: 'w9s2-e3', label: 'Data Drift', text: 'ข้อความนำเข้ามีอีโมจิและภาษาพูดที่ไม่เคยอยู่ในชุดฝึก' }
        ],
        steps: [
          {
            id: 'w9s2-step1',
            prompt: 'การทดสอบประเภทใดที่ตรวจจับความผิดปกติใน [w9s2-e1] ได้อย่างเป็นระบบ?',
            options: [
              { id: 'w9s2-step1-o1', label: 'Metamorphic Testing: กำหนดความสัมพันธ์ว่าเมื่อเปลี่ยนเฉพาะชื่อหรือช่องว่าง คะแนนต้องต่างกันไม่เกินเกณฑ์ที่ยอมรับ (เช่น ±2 คะแนน)', why: 'สร้าง Test Oracle เชิงคุณสมบัติเพื่อตรวจความอ่อนไหวผิดปกติใน [w9s2-e1]', score: 2 },
              { id: 'w9s2-step1-o2', label: 'ตรวจเฉพาะความเร็วในการตอบ API', why: 'ไม่ตรวจความคงที่ของคะแนนใน [w9s2-e1]', score: 0 },
              { id: 'w9s2-step1-o3', label: 'ดูค่าเฉลี่ย Accuracy รวมทั้งชุดเพียงตัวเลขเดียว', why: 'ค่าเฉลี่ยรวมอาจกลบความแกว่งเฉพาะรายใน [w9s2-e1]', score: 1 }
            ],
            bestId: 'w9s2-step1-o1'
          },
          {
            id: 'w9s2-step2',
            prompt: 'ควรเขียนกรณีทดสอบขอบเขตของกฎความมั่นใจใน [w9s2-e2] ด้วยค่าใด?',
            options: [
              { id: 'w9s2-step2-o1', label: 'ทดสอบ confidence = 0.74 (ต้องส่งผู้สอน), 0.75 (ผ่านเกณฑ์อัตโนมัติ), null/NaN และกรณี timeout (ต้อง fallback)', why: 'ใช้ BVA + Edge Case ตรวจเกณฑ์ตัดใน [w9s2-e2] ครบถ้วน', score: 2 },
              { id: 'w9s2-step2-o2', label: 'ทดสอบเฉพาะ confidence = 0.95', why: 'ไม่ตรวจเส้นทาง fallback และขอบเขต 0.75 ตาม [w9s2-e2]', score: 0 },
              { id: 'w9s2-step2-o3', label: 'ทดสอบ confidence = 0.50 และ 0.90 เท่านั้น', why: 'ตรวจได้บางส่วนแต่พลาดจุดตัดขอบเขต 0.74/0.75 ใน [w9s2-e2]', score: 1 }
            ],
            bestId: 'w9s2-step2-o1'
          },
          {
            id: 'w9s2-step3',
            prompt: 'ควรเพิ่ม Data Test ใดเพื่อรับมือข้อมูลจริงตาม [w9s2-e3]?',
            options: [
              { id: 'w9s2-step3-o1', label: 'เพิ่มชุดทดสอบ input ที่มีอีโมจิ ภาษาพูด ข้อความว่าง และข้อความยาวเกินกำหนด พร้อมตรวจ preprocessing และ fallback', why: 'จำลองสภาพแวดล้อมใช้งานจริงตาม [w9s2-e3] และป้องกันพังในระดับข้อมูล', score: 2 },
              { id: 'w9s2-step3-o2', label: 'ลบข้อมูลที่มีอีโมจิออกจากชุดทดสอบเพื่อให้คะแนนทดสอบสูงขึ้น', why: 'ปกปิดปัญหาจริงที่เกิดขึ้นกับผู้ใช้ใน [w9s2-e3]', score: 0 },
              { id: 'w9s2-step3-o3', label: 'ห้ามนักศึกษาพิมพ์เว้นวรรคหรืออีโมจิในกติกาแทนการทดสอบ', why: 'ลดปัญหาได้เล็กน้อยแต่ระบบยังไม่ทนทานต่อ input จริงใน [w9s2-e3]', score: 1 }
            ],
            bestId: 'w9s2-step3-o1'
          }
        ]
      }
    ],
    reflection: {
      prompt: 'สะท้อนคิด 3 ประโยค (Exit Ticket — บทที่ 5 ตอนที่ 1) เกี่ยวกับการออกแบบกรณีทดสอบและ Test Oracle',
      achievedPrompt: '1. สิ่งที่ทำได้แล้ว: ฉันสามารถแยก Verification/Validation และออกแบบกรณีทดสอบ EP/BVA/State/AI ได้อย่างไร?',
      evidencePrompt: '2. หลักฐานที่ใช้ยืนยัน: Test Case ใดในแผนทดสอบที่เชื่อมโยงกับ RTM และ Test Oracle ได้ชัดเจนที่สุด?',
      uncertaintyPrompt: '3. ประเด็นที่ยังไม่มั่นใจ / ข้อจำกัด: เทคนิคใด (BVA / State / Metamorphic / Fallback) ที่ยังอยากฝึกออกแบบเพิ่ม?'
    }
  },
  {
    id: 'w10',
    week: 10,
    bossGate: true,
    interactiveTool: 'seeded-random-test',
    chapter: 'บทที่ 5 (ตอนที่ 2): การทดสอบสุ่มค่าอัตโนมัติด้วยเมล็ดสุ่มและผลกระทบผู้ใช้ [BOSS GATE]',
    clos: ['CLO5', 'CLO6'],
    title: 'Reproducible Seed Automated Random Testing, RCA และ User Impact Assessment',
    artifact: 'ผลรันชุดทดสอบสุ่มค่าอัตโนมัติด้วยเมล็ดสุ่ม (ก่อน–หลังแก้บั๊ก) + รายงานผลกระทบต่อผู้ใช้ (CLO5)',
    summary: 'Boss Gate ด่านที่ 2 (CLO5): ปฏิบัติการทดสอบสุ่มค่าอัตโนมัติที่ทำซ้ำได้ด้วยเมล็ดสุ่ม (Reproducible Seed) ทดลองใส่บั๊กขอบเขต (score >= 60 → score > 60) เพื่อพิสูจน์การตรวจจับข้อบกพร่อง วิเคราะห์สาเหตุราก (RCA) และประเมินผลกระทบต่อผู้ใช้ 4 มิติ',
    obeWeek: 'สัปดาห์ที่ 11 (CRU-OBE3)',
    quiz: {
      passScore: 3,
      questions: [
        {
          id: 'w10-q1',
          prompt: 'เหตุใดการทดสอบสุ่มค่าอัตโนมัติสำหรับ CLO5 (บทที่ 5.25) จึงต้องกำหนด “เมล็ดสุ่ม (Reproducible Seed)” และบันทึกค่าเมล็ดสุ่มไว้ในหลักฐาน?',
          options: [
            'เพื่อให้เมื่อพบข้อบกพร่อง เพื่อนร่วมทีมและผู้สอนสามารถรันซ้ำด้วย seed เดิมและได้ลำดับค่าสุ่มเดิมเพื่อพิสูจน์ข้อบกพร่องและยืนยันการแก้ไขได้จริง',
            'เพื่อทำให้โปรแกรมทำงานช้าลง',
            'เพื่อสุ่มคะแนนให้นักศึกษาโดยไม่ต้องตรวจ',
            'เพื่อไม่ต้องทดสอบค่าขอบเขต'
          ],
          correctIndex: 0,
          explain: 'บทที่ 5.25 เน้นความสามารถในการทำซ้ำ (Reproducibility) ด้วยเมล็ดสุ่ม เพื่อให้ตรวจสอบข้อบกพร่องก่อน–หลังแก้ไขได้อย่างมีหลักฐาน'
        },
        {
          id: 'w10-q2',
          prompt: 'ในกิจกรรมตรวจจับข้อบกพร่องของบทที่ 5.25 เมื่อเปลี่ยนเงื่อนไขในฟังก์ชัน judge จาก score >= 60 เป็น score > 60 โดยคง Test Oracle เดิมไว้ ควรเกิดผลอย่างไร?',
          options: [
            'ชุดทดสอบต้องยังผ่านทั้งหมด',
            'ชุดทดสอบต้อง “ตรวจพบความล้มเหลว (FAIL)” ที่กรณี score = 60 (คาดหวัง PASS แต่ได้ RETRY) ซึ่งพิสูจน์ว่าชุดทดสอบมีอำนาจในการจับบั๊กจริง',
            'ต้องเปลี่ยน Test Oracle ให้เป็น > 60 ตามโค้ดที่แก้',
            'ลบกรณีคะแนน 60 ออกจากการทดสอบ'
          ],
          correctIndex: 1,
          explain: 'การใส่บั๊กจำลอง (Mutation/Fault Injection) แล้วชุดทดสอบจับได้ที่ขอบเขต score=60 พิสูจน์ว่า Test Oracle อิสระและตรวจจับความผิดพลาดได้จริง'
        },
        {
          id: 'w10-q3',
          prompt: 'การประเมินผลกระทบของข้อบกพร่องต่อผู้ใช้ (User Impact Assessment) ในบทที่ 5.26 พิจารณาอย่างน้อย 4 มิติใด?',
          options: [
            'ความถูกต้องของผล, ความสับสนในการใช้งาน, ความเป็นส่วนตัว และโอกาสเกิดความเสียหายเมื่อระบบแสดงความมั่นใจเกินจริง',
            'จำนวนบรรทัดโค้ด, ขนาดฟอนต์, สีพื้นหลัง และชื่อไฟล์',
            'ราคาคอมพิวเตอร์, ความเร็วเน็ต, ขนาดจอ และยี่ห้อมือถือ',
            'จำนวนไลก์, ยอดแชร์, คอมเมนต์ และยอดดาวน์โหลด'
          ],
          correctIndex: 0,
          explain: 'บทที่ 5.26 กำหนดให้เชื่อมข้อบกพร่องเชิงเทคนิคกับผู้ใช้จริงอย่างน้อย 4 มิติ พร้อมระบุความรุนแรง (1–3) ความถี่ และมาตรการป้องกัน'
        },
        {
          id: 'w10-q4',
          prompt: 'ข้อกำกับการประเมิน CLO5 ในภาคผนวก ก.1.1 ระบุหลักฐานสำคัญข้อใด?',
          options: [
            'แค่เขียนคำบรรยายขั้นตอนทดสอบโดยไม่ต้องรันก็เพียงพอแล้ว',
            'ต้องมีการรันชุดทดสอบสุ่มค่าที่ตรวจซ้ำได้จริง แสดง seed จำนวนกรณี ผลคาดหวัง/ผลจริง บันทึกก่อน–หลังแก้บั๊ก และวิเคราะห์ผลกระทบต่อผู้ใช้',
            'ส่งเฉพาะค่าเฉลี่ย Accuracy ของโมเดลก็เพียงพอ',
            'ให้ใช้ผลรันตัวอย่างเพื่ออ้างว่าระบบจริงทั้งหมดผ่านการทดสอบแล้ว'
          ],
          correctIndex: 1,
          explain: 'ภาคผนวก ก.1.1 และบทที่ 5.25 ระบุชัดว่าต้องมีผลรันที่ทำซ้ำได้จริง และต้องแยกขอบเขตว่าผลจากโปรแกรมตัวอย่างไม่ใช่หลักฐานว่าระบบทั้งหมดไร้ข้อบกพร่อง'
        }
      ]
    },
    fields: [
      { id: 'seedEvidence', label: 'บันทึกผลรันชุดทดสอบสุ่มค่าอัตโนมัติ (Seed, จำนวนรอบ, ก่อน–หลังแก้บั๊ก)', help: 'ระบุเมล็ดสุ่มอย่างน้อย 2 ค่า (เช่น seed=2401 และ seed=9001), ผลจับบั๊ก score>60 ที่คะแนน 60 และผลผ่านหลังคืนค่า score>=60' },
      { id: 'rca', label: 'การวิเคราะห์สาเหตุราก (Root Cause Analysis) & Regression Guard', help: 'อธิบายสาเหตุรากของข้อบกพร่อง วิธีป้องกันไม่ให้เกิดซ้ำ และข้อจำกัดของชุดทดสอบนี้' },
      { id: 'userImpact', label: 'รายงานประเมินผลกระทบต่อผู้ใช้ 4 มิติ (ความรุนแรง 1–3 & มาตรการป้องกัน)', help: 'วิเคราะห์ความถูกต้องของผล ความสับสน ความเป็นส่วนตัว และความมั่นใจเกินจริง พร้อมกลุ่มผู้ใช้ที่ได้รับผลกระทบ' }
    ],
    scenarios: [
      {
        id: 'w10s1',
        title: 'HeroHealth CLO5 Gate: สุ่มค่าอัตโนมัติจับบั๊กเกณฑ์ผ่าน 60 คะแนน',
        brief: 'หลังปรับปรุงฟังก์ชันตรวจผ่านภารกิจ นักเรียนบางคนที่ได้คะแนน 60 พอดีถูกแจ้งให้ทำซ้ำ และระบบไม่บันทึกสิทธิ์ปลดล็อกด่านถัดไป',
        evidence: [
          { id: 'w10s1-e1', label: 'Spec & Oracle', text: 'ข้อกำหนด: 0–59 = RETRY, 60–100 = PASS, <0 หรือ >100 = ValueError' },
          { id: 'w10s1-e2', label: 'Seeded Run Log', text: 'รัน random test ด้วย seed=2401 (200 เคส + ค่าขอบเขต) พบ FAIL ที่ score=60: expected PASS, actual RETRY' },
          { id: 'w10s1-e3', label: 'User Impact Note', text: 'นักเรียนที่ได้ 60 เสียสิทธิ์ปลดล็อกและเกิดความสับสนว่าทำไมคะแนนถึงเกณฑ์แต่ไม่ผ่าน' }
        ],
        steps: [
          {
            id: 'w10s1-step1',
            prompt: 'จากหลักฐาน [w10s1-e1] และ [w10s1-e2] ข้อใดเป็นข้อสรุปเชิงวิศวกรรมที่ถูกต้องที่สุด?',
            options: [
              { id: 'w10s1-step1-o1', label: 'พบบั๊ก off-by-one ที่ขอบเขต 60 (เช่น ใช้ score > 60 แทน score >= 60) ซึ่งทำซ้ำได้แน่นอนด้วย seed=2401', why: 'ชี้รากสาเหตุจาก [w10s1-e1]–[w10s1-e2] พร้อมหลักฐานที่ทำซ้ำได้จริง', score: 2 },
              { id: 'w10s1-step1-o2', label: 'เป็นความผิดพลาดแบบสุ่มของเครื่องผู้เรียนจึงทำซ้ำไม่ได้', why: '[w10s1-e2] พิสูจน์แล้วว่าทำซ้ำได้ด้วย seed=2401', score: 0 },
              { id: 'w10s1-step1-o3', label: 'ปรับข้อกำหนดเป็นต้องได้ 61 คะแนนเพื่อให้โค้ดผ่าน', why: 'ห้ามเปลี่ยนข้อกำหนด [w10s1-e1] เพียงเพื่อกลบบั๊กในโค้ด', score: 1 }
            ],
            bestId: 'w10s1-step1-o1'
          },
          {
            id: 'w10s1-step2',
            prompt: 'หลังแก้โค้ดกลับเป็น score >= 60 ควรสร้างหลักฐานทวนสอบใดก่อนปิด defect?',
            options: [
              { id: 'w10s1-step2-o1', label: 'รันชุดทดสอบเดิมด้วย seed=2401 ให้ผ่าน + รันเพิ่มด้วย seed ชุดที่สอง + บันทึกผลก่อนและหลังแก้ไข พร้อมเพิ่มเคส 60 เข้า regression CI', why: 'ปฏิบัติตามขั้นตอนบทที่ 5.25 ครบถ้วนทั้งการทำซ้ำและการกันถดถอยจาก [w10s1-e2]', score: 2 },
              { id: 'w10s1-step2-o2', label: 'ตรวจดูด้วยตาเปล่าแล้วปิด issue ทันที', why: 'ขาดหลักฐานรันซ้ำหลังแก้ตาม [w10s1-e2]', score: 0 },
              { id: 'w10s1-step2-o3', label: 'รันทดสอบเฉพาะ score=75 เคสเดียว', why: 'ไม่ยืนยันการแก้ขอบเขต 60 ที่พังใน [w10s1-e2]', score: 1 }
            ],
            bestId: 'w10s1-step2-o1'
          },
          {
            id: 'w10s1-step3',
            prompt: 'ในรายงาน User Impact Assessment ควรประเมินผลกระทบและข้อจำกัดของหลักฐานอย่างไร?',
            options: [
              { id: 'w10s1-step3-o1', label: 'ระบุผลกระทบต่อสิทธิ์ผู้เรียนและความสับสนตาม [w10s1-e3] พร้อมกำหนดความรุนแรง มาตรการป้องกัน และระบุข้อจำกัดว่าชุดทดสอบนี้ตรวจเฉพาะกฎคะแนนยังไม่แทนการทดสอบระบบทั้งหมด', why: 'ครบทั้ง 4 มิติและความซื่อสัตย์ต่อขอบเขตหลักฐานตามบทที่ 5.25–5.26 และ [w10s1-e3]', score: 2 },
              { id: 'w10s1-step3-o2', label: 'สรุปว่าระบบ HeroHealth ทั้งหมดไม่มีบั๊กเหลืออยู่แล้ว 100%', why: 'อ้างเกินขอบเขตหลักฐาน [w10s1-e2] ขัดหลักบทที่ 5.3 และ 5.25', score: 0 },
              { id: 'w10s1-step3-o3', label: 'ระบุแค่ว่าเป็นบั๊กเล็กน้อยเพราะกระทบเฉพาะคนได้ 60', why: 'มองข้ามผลกระทบต่อสิทธิและความเชื่อมั่นผู้ใช้ใน [w10s1-e3]', score: 1 }
            ],
            bestId: 'w10s1-step3-o1'
          }
        ]
      },
      {
        id: 'w10s2',
        title: 'AI Logout/Login Session Leak (กรณีศึกษาเชิงวิศวกรรม 5)',
        brief: 'ในห้องปฏิบัติการที่ใช้คอมพิวเตอร์ร่วมกัน นักศึกษาคนที่ 2 เข้าสู่ระบบต่อจากคนที่ 1 แล้วเห็นผลความคืบหน้าและคำแนะนำ AI ของคนแรกปนอยู่ในหน้าจอ',
        evidence: [
          { id: 'w10s2-e1', label: 'Repro Trace', text: 'Logout ไม่ได้ล้าง cache ฝั่ง client และ key ความคืบหน้าไม่ผูกกับ userId' },
          { id: 'w10s2-e2', label: 'Automated Test', text: 'ชุดทดสอบอัตโนมัติจำลองสลับบัญชี A → logout → login B พบข้อมูลของ A หลุดมาในหน้าจอ B' },
          { id: 'w10s2-e3', label: 'Privacy Impact', text: 'เปิดเผยคะแนนและประวัติการเรียนของผู้อื่นบนเครื่องห้องแล็บสาธารณะ (ความรุนแรงระดับ 3)' }
        ],
        steps: [
          {
            id: 'w10s2-step1',
            prompt: 'เหตุใดความผิดพลาดนี้จึงต้องจัดระดับความรุนแรงสูงสุด (Severity 3) ในการประเมินผลกระทบต่อผู้ใช้?',
            options: [
              { id: 'w10s2-step1-o1', label: 'กระทบทั้งความเป็นส่วนตัว (เปิดเผยข้อมูลผู้อื่น) และความถูกต้องของสถานะความคืบหน้าบนเครื่องใช้ร่วมกันตาม [w10s2-e3]', why: 'เชื่อมตรงกับมิติ Privacy และ Correctness ของบทที่ 5.26 และ [w10s2-e3]', score: 2 },
              { id: 'w10s2-step1-o2', label: 'เป็นเรื่องเล็กเพราะผู้เรียนแค่กดรีเฟรชเองก็ได้', why: 'มองข้ามการรั่วไหลข้อมูลส่วนบุคคลใน [w10s2-e3] และไม่แก้สาเหตุใน [w10s2-e1]', score: 0 },
              { id: 'w10s2-step1-o3', label: 'เพราะทำให้สีธีมหน้าจอเพี้ยน', why: 'ไม่ตรงสาเหตุและผลกระทบจริงใน [w10s2-e1]–[w10s2-e3]', score: 1 }
            ],
            bestId: 'w10s2-step1-o1'
          },
          {
            id: 'w10s2-step2',
            prompt: 'แนวทางแก้ไขรากสาเหตุตาม [w10s2-e1] ที่ถูกต้องคือข้อใด?',
            options: [
              { id: 'w10s2-step2-o1', label: 'แยก storage key/cache ตาม userId, ล้าง session/cache ทั้งหมดเมื่อ logout และบังคับโหลดสถานะใหม่จาก Source of Truth เมื่อ login บัญชีใหม่', why: 'ปิดสาเหตุรากทั้งสองจุดที่พบใน [w10s2-e1]', score: 2 },
              { id: 'w10s2-step2-o2', label: 'ติดป้ายกระดาษหน้าห้องแล็บเตือนให้นักศึกษาล้างคุกกี้เอง', why: 'ไม่แก้ข้อบกพร่องในซอฟต์แวร์ตาม [w10s2-e1] และยังเสี่ยงต่อ [w10s2-e3]', score: 1 },
              { id: 'w10s2-step2-o3', label: 'ซ่อนชื่อผู้ใช้บนมุมขวาบนเพื่อไม่ให้รู้ว่าเป็นข้อมูลใคร', why: 'ยิ่งเพิ่มความสับสนและไม่แก้ข้อมูลรั่วใน [w10s2-e1]–[w10s2-e3]', score: 0 }
            ],
            bestId: 'w10s2-step2-o1'
          },
          {
            id: 'w10s2-step3',
            prompt: 'ควรใช้หลักฐานใดจาก [w10s2-e2] เพื่อกันไม่ให้บั๊กนี้กลับมาอีก?',
            options: [
              { id: 'w10s2-step3-o1', label: 'บรรจุชุดทดสอบสลับบัญชี A → logout → login B (พร้อมสุ่มลำดับ session ด้วย seed) เข้าสู่ Regression Suite ทุกครั้งก่อนปล่อยรุ่น', why: 'เปลี่ยนหลักฐานใน [w10s2-e2] ให้เป็น regression guard ถาวร', score: 2 },
              { id: 'w10s2-step3-o2', label: 'ทดสอบด้วยบัญชีเดียวซ้ำ ๆ', why: 'ไม่สามารถจับปัญหาข้ามบัญชีแบบ [w10s2-e2] ได้', score: 0 },
              { id: 'w10s2-step3-o3', label: 'ลบเทสต์ออกหลังแก้เสร็จเพื่อลดเวลา CI', why: 'เปิดโอกาสให้เกิด regression ซ้ำกับ [w10s2-e1]–[w10s2-e3]', score: 1 }
            ],
            bestId: 'w10s2-step3-o1'
          }
        ]
      }
    ],
    reflection: {
      prompt: 'สะท้อนคิด 3 ประโยค (Exit Ticket — Boss Gate สัปดาห์ที่ 10 / CLO5) เกี่ยวกับการทดสอบสุ่มค่าด้วยเมล็ดสุ่มและผลกระทบผู้ใช้',
      achievedPrompt: '1. สิ่งที่ทำได้แล้ว: ฉันสามารถรันชุดทดสอบสุ่มค่าอัตโนมัติด้วยเมล็ดสุ่มและตรวจจับบั๊กขอบเขต score>60 ได้อย่างไร?',
      evidencePrompt: '2. หลักฐานที่ใช้ยืนยัน: ค่า seed, จำนวนกรณีทดสอบ และผลการประเมิน User Impact ใดที่ฉันใช้ยืนยัน?',
      uncertaintyPrompt: '3. ประเด็นที่ยังไม่มั่นใจ / ข้อจำกัด: ข้อจำกัดใดของการทดสอบสุ่มค่าที่ยังต้องระวังหรืออยากเรียนรู้เพิ่มเติม?'
    }
  }
];

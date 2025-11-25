import express from "express";
import axios from "axios";
import "dotenv/config";

const app = express();
app.use(express.json());

const LINE_TOKEN = process.env.CHANNEL_ACCESS_TOKEN;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-4o-mini";

// ---------- 1) FAQ พระสอนศีลธรรม ----------
function getFaqReply(text) {
  const msg = text.trim();

  if (msg.includes("สมัคร")) {
    return (
      "การสมัครเป็นพระสอนศีลธรรม:\n" +
      "1) กรอกแบบฟอร์มสมัคร (ภาคผนวก 1)\n" +
      "2) แนบสำเนาบัตรประชาชน หนังสือรับรองเจ้าอาวาส วุฒิการศึกษา รูปถ่าย 1 นิ้ว\n" +
      "3) ยื่นที่สำนักงานศึกษาพระพุทธศาสนา มจร. จังหวัดของท่าน หรือผ่านเว็บ http://www.mbpra.mcu.ac.th"
    );
  }

  if (msg.includes("รายงานผล") || msg.includes("ส่งรายงาน")) {
    return (
      "การรายงานผลการปฏิบัติงานประจำเดือน:\n" +
      "ให้รายงานผ่านเว็บไซต์ http://www.mbpra.mcu.ac.th ตาม 6 ขั้นตอน:\n" +
      "1) เข้าหน้าเว็บ\n2) Login ด้วยเลขบัตรประชาชน\n3) บันทึกชั่วโมงสอน\n4) ตรวจสอบข้อมูล\n5) พิมพ์ใบรายงาน\n6) ลงนามและส่งให้ผู้ประสานงานจังหวัด"
    );
  }

  if (msg.includes("ชั่วโมงสอน") || msg.includes("คาบ") || msg.includes("เวลาสอน")) {
    return (
      "ภาระงานสอน: พระสอนศีลธรรมต้องสอนไม่น้อยกว่า 1 คาบต่อสัปดาห์ครับ " +
      "หากโรงเรียนจัดเวลาไม่ได้ สามารถกำหนดเป็นกิจกรรมพระพุทธศาสนาแทนได้"
    );
  }

  if (msg.includes("ต่อสัญญา") || msg.includes("บันทึกข้อตกลง")) {
    return (
      "การต่อสัญญา / บันทึกข้อตกลง:\n" +
      "ต้องต่ออายุทุกวันที่ 1 ตุลาคม ของปีงบประมาณ โดยใช้แบบฟอร์ม มจร " +
      "พร้อมเอกสารประกอบเช่น สำเนาบัตรประชาชน หนังสือรับรองเจ้าอาวาส เป็นต้น"
    );
  }

  // ยังขยาย FAQ เพิ่มได้อีกเยอะ
  return null;
}

// ---------- 2) ถาม ChatGPT ----------
async function askChatGPT(userText) {
  const systemPrompt =
    "คุณคือผู้ช่วย AI สำหรับพระสอนศีลธรรม มจร. " +
    "ตอบสั้น กระชับ สุภาพ ใช้ภาษาไทย เข้าใจง่าย และไม่ให้ข้อมูลที่ขัดกับพระธรรมวินัย.";

  const res = await axios.post(
    "https://api.openai.com/v1/chat/completions",
    {
      model: OPENAI_MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userText }
      ],
      max_tokens: 400
    },
    {
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY}`,
        "Content-Type": "application/json"
      }
    }
  );

  return res.data.choices[0].message.content.trim();
}

// ---------- 3) Webhook จาก LINE ----------
app.post("/webhook", async (req, res) => {
  const events = req.body.events || [];

  for (const event of events) {
    if (event.type !== "message" || event.message.type !== "text") continue;

    const userText = event.message.text;
    const replyToken = event.replyToken;

    // 3.1 ลองตอบจาก FAQ ดูก่อน
    let replyText = getFaqReply(userText);

    // 3.2 ถ้าไม่มีใน FAQ ค่อยถาม ChatGPT
    if (!replyText) {
      try {
        replyText = await askChatGPT(userText);
      } catch (err) {
        console.error("OpenAI error:", err?.response?.data || err);
        replyText =
          "ขอโทษครับ ระบบ AI มีปัญหาชั่วคราว กรุณาลองใหม่อีกครั้งภายหลัง";
      }
    }

    // 3.3 ส่งข้อความกลับไป LINE
    await axios.post(
      "https://api.line.me/v2/bot/message/reply",
      {
        replyToken,
        messages: [{ type: "text", text: replyText }]
      },
      {
        headers: {
          Authorization: `Bearer ${LINE_TOKEN}`,
          "Content-Type": "application/json"
        }
      }
    );
  }

  res.sendStatus(200);
});

// ---------- 4) Start server ----------
const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`LINE Webhook listening on port ${port}`);
});

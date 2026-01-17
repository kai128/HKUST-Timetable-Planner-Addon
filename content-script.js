const message = 'HKUST-Timetable-Planner-Addon No Longer Available\n\nCheck out UST Planner created by ckt1031?\nBy clicking Yes, you will be redirected to:\nhttps://hkust-timetable-planner-gecko.vercel.app/';

if(window.confirm(message)){
  window.location.replace("https://hkust-timetable-planner-gecko.vercel.app/");
}
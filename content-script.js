/**
* Finds an element with the specified text content within the given element and selector.
* @param {Element} element - The element to search within.
* @param {string} selector - The CSS selector to query for elements within the specified element.
* @param {string} text - The text content to search for within the elements.
* @returns {Element|null} - The first element found matching the selector and containing the specified text, or null if not found.
*/
function contains(element, selector, text) {
  return Array.prototype.find.call(element.querySelectorAll(selector), e => e.textContent.includes(text));
}


const maxColumns = 3;

const semesterDropdown = document.querySelector('.semester-dropdown');
let clonedList = semesterDropdown.querySelector('li').cloneNode(true);
semesterDropdown.appendChild(clonedList);

clonedList.querySelectorAll('a').forEach(e => {
  e.removeAttribute('disabled');
  e.removeAttribute('class');
});

const thisYear = new Date().getFullYear();

// Generate and append new list items for the desired number of columns
semesterDropdown.replaceChildren(...Array(maxColumns).fill(0).map((_, i) => {
  const c = clonedList.cloneNode(true);
  const formattedYear = `${thisYear - i}-${(thisYear - i + 1) % 100}`;
  const slicedYear = formattedYear.slice(2, 4);

  c.setAttribute('data-year', slicedYear);
  c.querySelector('h5').textContent = formattedYear;
  return c;
}));

const dropdown = document.querySelector('.semester-select');
const year = dropdown.querySelector('strong').textContent;
const sem = dropdown.querySelector('em').textContent;
console.log(year + " " + sem);

const p = contains(semesterDropdown, "h5", year).parentNode;
p.querySelector('h5').textContent = year;
contains(p, "a", sem).setAttribute('class', 'selected');

//Collecting course data from CLASS SCHEDULE & QUOTA (https://w5.ab.ust.hk/wcq/cgi-bin/)

async function getExternalHTMLnTurnToJSON(url) {

  // Function to convert day string to numeric day_of_week
  function dayToNumber(dayStr) {
    var days = [];
    const stringToDays = {
      'Mo': 1, 'Tu': 2, 'We': 3, 'Th': 4, 'Fr': 5, 'Sa': 6, 'Su': 7
    };

    for (var i = 0; i < dayStr.length; i += 2) {
      const dayCode = dayStr.substring(i, i + 2);
      days.push(stringToDays[dayCode] || 0);
    }

    return days;
  }

  // Function to convert time string to minutes since midnight
  function timeToMinutes(timeStr) {
    const [time, modifier] = timeStr.split(/(AM|PM)/);
    let [hours, minutes] = time.split(':').map(Number);

    if (modifier === 'PM' && hours !== 12) {
      hours += 12;
    }
    if (modifier === 'AM' && hours === 12) {
      hours = 0;
    }

    return hours * 100 + minutes;
  }

  // Function to extract credits from course title
  function extractCredits(title) {
    const match = title.match(/\((\d+(\.\d+)?) units?\)/);
    return match ? parseFloat(match[1]) : 0;
  }

  // Function to extract course code and name
  function extractCourseInfo(subjectText) {
    const parts = subjectText.split(' - ');
    const [subject, code] = parts[0].split(' ');
    const name = parts[1] ? parts[1].replace(/\(\d+(\.\d+)? units?\)/, '').trim() : '';
    const value = subject + code;

    return { subject, code, name, value };
  }

  /**********************************************************************************/
  //Getting html from CLASS SCHEDULE & QUOTA
  async function fetchAndParseCourseData(targetUrl) {
    try {
      // Send message to background script to fetch HTML
      const response = await chrome.runtime.sendMessage({
        action: 'fetchHTML',
        url: targetUrl
      });

      if (response.success) {
        return response.html;
      } else {
        console.error('Failed to fetch HTML:', response.error);
        return { error: true, message: response.error };
      }
    } catch (error) {
      console.error('Error in content script:', error);
      return { error: true, message: error.message };
    }
  }
  const htmlString = await fetchAndParseCourseData(url);
  const doc = new DOMParser().parseFromString(htmlString, "text/html");
  console.log(doc);

  // Main parsing logic
  const courses = doc.querySelectorAll('.course');

  var result = {
    error: false,
    list: []
  };

  //console.log(courses);

  courses.forEach(course => {
    // Extract course basic info
    const subjectElement = course.querySelector('.subject');
    if (!subjectElement) return;

    const subjectText = subjectElement.textContent.trim();
    const { subject, code, name, value } = extractCourseInfo(subjectText);
    const credits = extractCredits(subjectText);

    // Check for prerequisites, corequisites, exclusions
    const courseAttr = course.querySelector('.courseattr .popupdetail');
    let hasPrerequisite = false;
    let hasCorequisite = false;
    let hasExclusion = false;

    if (courseAttr) {
      const text = courseAttr.textContent;
      hasPrerequisite = text.includes('PRE-REQUISITE');
      hasCorequisite = text.includes('CO-REQUISITE');
      hasExclusion = text.includes('EXCLUSION');
    }

    // Check for matching requirement
    const matchingElement = course.querySelector('.matching');
    const hasMatching = !!matchingElement;

    // Parse sections
    const sections = [];
    const sectionRows = course.querySelectorAll('.sections tr');
    let currentSection = null;

    var row1EndTime;
    var row1StartTime
    sectionRows.forEach(row => {
      if (row.classList.contains('mainRow')) {
        // New section
        if (currentSection) {
          sections.push(currentSection);
        }

        const sectionText = row.cells[0].textContent.trim();
        const sectionMatch = sectionText.match(/([A-Za-z0-9]+)\s*\((\d+)\)/);

        if (sectionMatch) {
          const number = parseInt(sectionMatch[2], 10);
          const quota = parseInt(row.cells[5]?.textContent || 0, 10);
          const enrolled = parseInt(row.cells[6]?.textContent || 0, 10);
          const available = parseInt(row.cells[7]?.textContent || 0, 10);
          const waitlist = parseInt(row.cells[8]?.textContent || 0, 10);

          currentSection = {
            section: sectionMatch[1],
            number: number,
            quota: quota,
            enrolled: enrolled,
            available: available,
            waitlist: waitlist,
            sessions: []
          };

          // Parse first session
          const timeText = row.cells[1].textContent.trim();

          if (timeText !== 'TBA') {
            var timeParts = timeText.split(' ');
            console.log(timeParts);
            if (timeParts.length > 4) {
              for (var i = 0; i < 4; i++) {
                timeParts[i] = timeParts[i + 2];
              }
              timeParts[0] = timeParts[0].substring(11, timeParts[0].length);
              timeParts = timeParts.slice(0, 4);
            }
            console.log(timeParts);
            if (timeParts.length >= 3) {
              /*const daysOfWeek = dayToNumber(timeParts[2].substring(11, timeParts[2].length));
              const startTime = timeToMinutes(timeParts[3]);
              const endTime = timeToMinutes(timeParts[5]);*/
              const daysOfWeek = dayToNumber(timeParts[0]);
              const startTime = timeToMinutes(timeParts[1]);
              const endTime = timeToMinutes(timeParts[3]);
              const venue = row.cells[2].textContent.trim();
              // Extract instructors
              const instructors = [];
              const taLinks = row.querySelectorAll('.taList');
              taLinks.forEach(link => {
                instructors.push(link.textContent.trim());
              });
              const instructorLinks = row.querySelectorAll('.instructorList a');
              instructorLinks.forEach(link => {
                instructors.push(link.textContent.trim());
              });
              daysOfWeek.forEach(dayOfWeek => {
                currentSection.sessions.push({
                  day_of_week: dayOfWeek,
                  start: startTime,
                  end: endTime,
                  venue: (venue == 'TBA') ? '' : venue,
                  instructors: instructors
                });
              });
              row1StartTime = startTime;
              row1EndTime = endTime;
            }
          } else {
            currentSection.sessions.push({
              day_of_week: 0,
              start: 0,
              end: 0,
              venue: '',
              instructors: []
            });
          }
        }
      } else if (row.classList.contains('otherRow') && currentSection) {
        // Additional session for current section
        const timeText = row.cells[1].textContent.trim();
        block: {
          if (timeText !== 'TBA') {
            var timeParts = timeText.split(' ');
            if (timeParts.length > 4) {
              for (var i = 0; i < 4; i++) {
                timeParts[i] = timeParts[i + 2];
              }
              timeParts[0] = timeParts[0].substring(11, timeParts[0].length);
              timeParts = timeParts.slice(0, 4);
            }
            if (timeParts.length >= 3) {
              const daysOfWeek = dayToNumber(timeParts[0]);
              const startTime = timeToMinutes(timeParts[1]);
              const endTime = timeToMinutes(timeParts[3]);
              const venue = row.cells[2].textContent.trim();
              //console.log(`startTime: ${startTime}\nrow1StartTime: ${row1StartTime}\nendTime: ${endTime}\nrow1EndTime: ${row1EndTime}`);
              if (startTime == row1StartTime || endTime == row1EndTime) { break block; }

              // Extract instructors
              const instructors = [];
              const taLinks = row.querySelectorAll('.taList');
              taLinks.forEach(link => {
                instructors.push(link.textContent.trim());
              });
              const instructorLinks = row.querySelectorAll('.instructorList');
              instructorLinks.forEach(link => {
                instructors.push(link.textContent.trim());
              });

              daysOfWeek.forEach(dayOfWeek => {
                currentSection.sessions.push({
                  day_of_week: dayOfWeek,
                  start: startTime,
                  end: endTime,
                  venue: (venue == 'TBA') ? '' : venue,
                  instructors: instructors
                });
              });
            }
          }
        }

      }
    });

    // Add the last section
    if (currentSection) {
      sections.push(currentSection);
    }

    // Calculate total quota and waitlist status
    const totalQuota = sections.reduce((sum, sec) => sum + sec.quota, 0);
    const hasWaitlist = sections.some(sec => sec.waitlist > 0);

    // Find the id (use first section number or course anchor)
    let id = Math.floor(Math.random() * 20000) + 1;

    // Add course to result
    result.list.push({
      type: "timetable-planner",
      value: value,
      title: `${subject} ${code}`,
      subtitle: name,
      half: false,
      icon: "",
      is_favourited: false,
      metadata: {
        credits: credits,
        show_flags: false,
        taken: false,
        //prerequisite: hasPrerequisite,
        //corequisite: hasCorequisite,
        //exclusion: hasExclusion,
        prerequisite: true,
        corequisite: true,
        exclusion: true,
        review_count: null,
        id: id,
        subject: subject,
        code: code,
        name: name,
        matching: hasMatching,
        is_favourited: false,
        is_subscribed: null,
        sections: sections,
        is_planned: false,
        quota: totalQuota,
        waitlist: hasWaitlist,
        category_short: "",
        category_long: ""
      }
    });
  });

  return result;
}

async function main() {
  const url = `https://w5.ab.ust.hk/wcq/cgi-bin/2530/subject/MECH`;
  const courseData = await getExternalHTMLnTurnToJSON(url);
  console.log(JSON.stringify(courseData, null, 2));
}



/*


// Store original fetch
const originalFetch = window.fetch;

// Override fetch
window.fetch = function (...args) {
  const url = args[0];

  // Check if it's a request we want to intercept
  if (url.includes('/selector/query') && url.includes('semester=2530')) {
    return new Promise(async (resolve) => {
      // Use a CORS proxy if needed
      const altUrl = `https://cors-anywhere.herokuapp.com/https://admlu65.ust.hk/`;

      const htmlResponse = await originalFetch(altUrl);
      const html = await htmlResponse.text();

      // Parse HTML in the browser
      const parser = new DOMParser();
      const doc = parser.parseFromString(html, 'text/html');
      
      const externalHTML = `https://w5.ab.ust.hk/wcq/cgi-bin/`;
      const courseData = parseExternalHTML(externalHTML);
      console.log(JSON.stringify(courseData, null, 2));


      // Create a fake response
      resolve(new Response(JSON.stringify(courseData), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      }));
    });
  }

  // For other requests, use original fetch
  return originalFetch.apply(this, args);
};


main();
*/
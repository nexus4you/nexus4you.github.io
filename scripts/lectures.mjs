const semesters = {
  spring: ['Spring', '1학기'],
  summer: ['Summer', '여름 계절학기'],
  fall: ['Fall', '2학기'],
  winter: ['Winter', '겨울 계절학기']
};

export function lecturePages(courses, posts, { escape, bi, validExternal }) {
  const order = Object.keys(semesters);
  for (const { year, semester, title } of courses) {
    if (!Number.isInteger(year) || year < 1900 || year > 9999 || !order.includes(semester)) {
      throw new Error(`강의 연도 또는 학기 오류: ${title}`);
    }
  }
  for (const { date, title } of posts) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date))
      || new Date(date).toISOString().slice(0, 10) !== date) {
      throw new Error(`강의 공지 게시일 오류: ${title}`);
    }
  }

  const titles = (item) => bi(item.titleEn?.trim() || item.title, item.title);
  const link = (url, label) => url ? `<a class="text-link" href="${escape(validExternal(url))}">${label}</a>` : '';
  const sections = (value) => {
    const numbers = value?.split(',').map((n) => n.trim()).filter(Boolean) || [];
    if (!numbers.length) return '';
    const list = numbers.join(', ');
    return `<span class="lecture-sections">${bi(`${numbers.length === 1 ? 'Section' : 'Sections'} ${list}`, `${list}분반`)}</span>`;
  };
  const courseRow = (course) => `<article class="lecture-course">
    <span class="lecture-semester">${bi(...semesters[course.semester])}</span>
    <h3>${titles(course)}</h3>
    ${course.code || course.sections ? `<div class="lecture-meta">
      ${course.code ? `<span class="lecture-code">${escape(course.code)}</span>` : ''}
      ${sections(course.sections)}
    </div>` : ''}
    ${link(course.syllabusUrl, bi('Syllabus', '강의계획서'))}
  </article>`;
  const postRow = (post) => {
    const course = post.course?.trim() || '';
    return `<details class="lecture-post" data-lecture-year="${post.date.slice(0, 4)}" data-course="${escape(course)}">
      <summary>
        <time datetime="${post.date}">${post.date}</time>
        ${course ? `<span class="lecture-course-name">${escape(course)}</span>` : ''}
        <strong>${titles(post)}</strong>
      </summary>
      <div class="lecture-body">
        <p>${bi(post.bodyEn?.trim() || post.body, post.body).replace(/\r\n?|\n/g, '<br>')}</p>
        ${link(post.resourceUrl, bi('Course materials', '강의 자료'))}
      </div>
    </details>`;
  };

  const controls = (years, names = []) => {
    if (years.length < 2 && names.length < 2) return '';
    const byYear = years.length > 1 ? `<fieldset class="year-filter" data-lecture-filter hidden>
      <legend class="sr-only">${bi('Year', '연도')}</legend>
      <div>${['', ...years].map((year) => `<label class="year-option"><input type="radio" name="year" value="${year}"${year === '' ? ' checked' : ''}><span${year ? '' : ' data-ko="전체"'}>${year || 'All'}</span></label>`).join('')}</div>
    </fieldset>` : '';
    const byCourse = names.length > 1 ? `<select data-course-filter hidden aria-label="Course">
      <option value="" data-ko="전체 과목">All courses</option>
      ${names.map((name) => `<option value="${escape(name)}">${escape(name)}</option>`).join('')}
    </select>` : '';
    return `<div class="lecture-controls">${byYear}${byCourse}</div>`;
  };

  const sorted = [...courses].sort((a, b) => b.year - a.year || order.indexOf(b.semester) - order.indexOf(a.semester));
  const notices = [...posts].reverse().sort((a, b) => b.date.localeCompare(a.date));
  const years = [...new Set(sorted.map((course) => course.year))];
  const postYears = [...new Set(notices.map((post) => post.date.slice(0, 4)))];
  const names = [...new Set(notices.map((post) => post.course?.trim()).filter(Boolean))].sort();
  return [{
    id: 'info', name: 'Lecture Info', url: '/lecture/', description: 'Courses by year and semester.',
    content: `<section class="container section lecture-section" id="info" aria-label="Lecture Info">
      ${controls(years)}
      ${years.map((year) => `<section class="lecture-year" data-lecture-year="${year}">
        <h2>${year}</h2>
        ${sorted.filter((course) => course.year === year).map(courseRow).join('')}
      </section>`).join('')}
      ${!years.length ? `<p class="empty">${bi('No courses listed yet.', '등록된 강의가 없습니다.')}</p>` : ''}
    </section>`
  }, {
    id: 'board', name: 'Lecture Board', url: '/lecture/board/', description: 'Course announcements and materials.',
    content: `<section class="container section lecture-section" id="board" aria-label="Lecture Board">
      ${controls(postYears, names)}
      ${notices.map(postRow).join('')}
      ${notices.length
        ? `<p class="empty" data-lecture-empty hidden role="status">${bi('No matching notices.', '조건에 맞는 강의 공지가 없습니다.')}</p>`
        : `<p class="empty">${bi('No course notices yet.', '등록된 강의 공지가 없습니다.')}</p>`}
    </section>`
  }];
}

import { axiosPrivate } from '../../../core/api/axiosPrivate';

const call = async (request, fallback) => {
  try {
    const res = await request();
    return res.data.data;
  } catch (error) {
    throw new Error(error?.response?.data?.message || fallback, { cause: error });
  }
};

/** Help & Support of one desk — members' messages and the contact details they see */
const createSupportService = (BASE) => ({
  list: (status, page) => call(() => axiosPrivate.get(BASE, { params: { status, page } }), 'Could not load the help requests.'),
  openCount: () => call(() => axiosPrivate.get(`${BASE}/count`), 'Could not load the count.').then(d => Number(d?.open) || 0),
  // body: { reply?, status? }
  update: (id, body) => call(() => axiosPrivate.put(`${BASE}/requests/${id}`, body), 'Could not save. Please try again.'),
  getContact: () => call(() => axiosPrivate.get(`${BASE}/contact`), 'Could not load the contact details.'),
  saveContact: (contact) => call(() => axiosPrivate.put(`${BASE}/contact`, contact), 'Could not save the contact details.'),
  // faqs: [{ question, answer }], the whole list in order
  getFaqs: () => call(() => axiosPrivate.get(`${BASE}/faqs`), 'Could not load the questions.'),
  saveFaqs: (faqs) => call(() => axiosPrivate.put(`${BASE}/faqs`, { faqs }), 'Could not save the questions.')
});

// Separate desks: Settings → Help & Support, and Matrimonial → Help & Support
export const supportService = createSupportService('/admin/support');
export const matrimonialSupportService = createSupportService('/admin/matrimonial-support');

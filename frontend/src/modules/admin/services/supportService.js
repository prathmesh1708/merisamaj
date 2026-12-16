import { axiosPrivate } from '../../../core/api/axiosPrivate';

const BASE = '/admin/support';
const call = async (request, fallback) => {
  try {
    const res = await request();
    return res.data.data;
  } catch (error) {
    throw new Error(error?.response?.data?.message || fallback, { cause: error });
  }
};

/** Help & Support — members' messages and the contact details they see */
export const supportService = {
  list: (status, page) => call(() => axiosPrivate.get(BASE, { params: { status, page } }), 'Could not load the help requests.'),
  openCount: () => call(() => axiosPrivate.get(`${BASE}/count`), 'Could not load the count.').then(d => Number(d?.open) || 0),
  // body: { reply?, status? }
  update: (id, body) => call(() => axiosPrivate.put(`${BASE}/requests/${id}`, body), 'Could not save. Please try again.'),
  getContact: () => call(() => axiosPrivate.get(`${BASE}/contact`), 'Could not load the contact details.'),
  saveContact: (contact) => call(() => axiosPrivate.put(`${BASE}/contact`, contact), 'Could not save the contact details.')
};

export default supportService;

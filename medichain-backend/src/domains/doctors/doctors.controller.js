// ═══════════════════════════════════════════════════════════════
// doctors.controller.js
// ═══════════════════════════════════════════════════════════════
import * as doctorsService from './doctors.service.js';
import { success }         from '../../utils/apiResponse.js';

export async function search(req, res, next) {
  try {
    const { specialization, name, minRating, page, limit } = req.query;
    const doctors = await doctorsService.searchDoctors({
      specialization, name,
      minRating: minRating ? parseFloat(minRating) : undefined,
      page:      parseInt(page)  || 1,
      limit:     parseInt(limit) || 20,
    });
    success(res, doctors);
  } catch (err) { next(err); }
}

export async function getOne(req, res, next) {
  try {
    const doctor = await doctorsService.getDoctorProfile(req.params.id);
    success(res, doctor);
  } catch (err) { next(err); }
}

export async function getAvailability(req, res, next) {
  try {
    const date   = req.query.date ?? new Date().toISOString().split('T')[0];
    const result = await doctorsService.getAvailability(req.params.id, date);
    success(res, result);
  } catch (err) { next(err); }
}

export async function updateProfile(req, res, next) {
  try {
    const profile = await doctorsService.updateProfile(req.user.id, req.body);
    success(res, profile);
  } catch (err) { next(err); }
}

export async function submitRating(req, res, next) {
  try {
    const rating = await doctorsService.submitRating(
      req.user.id, req.params.id, req.body
    );
    success(res, rating, 201);
  } catch (err) { next(err); }
}

export async function getRatings(req, res, next) {
  try {
    const page    = parseInt(req.query.page) || 1;
    const ratings = await doctorsService.getDoctorRatings(req.params.id, page);
    success(res, ratings);
  } catch (err) { next(err); }
}

process.env.JWT_SECRET = 'test_secret_for_database_error_tests_0123456789';

const test = require('node:test');
const assert = require('node:assert/strict');
const { unwrap } = require('../backend/services/db');
const { errorHandler } = require('../backend/middleware/error');

function responseFor(error) {
  const response = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };
  errorHandler(error, {}, response, nextError => { throw nextError; });
  return response;
}

function duplicateResponse(constraint) {
  let error;
  try {
    unwrap({ error: {
      code: '23505',
      message: `duplicate key value violates unique constraint "${constraint}"`,
      details: 'Key already exists.'
    } });
  } catch (caught) {
    error = caught;
  }
  assert.ok(error);
  return responseFor(error);
}

test('maps known unique constraints to clear conflict messages', () => {
  const cases = [
    ['users_email_lower_uq', 'Email already registered.'],
    ['users_phone_digits_uq', 'Phone number already registered.'],
    ['companies_owner_key', 'Company already registered.'],
    ['job_applications_job_applicant_key', 'Application already submitted.']
  ];

  for (const [constraint, message] of cases) {
    const response = duplicateResponse(constraint);
    assert.equal(response.statusCode, 409);
    assert.equal(response.body.message, message);
  }
});

test('uses a safe generic message for other unique constraints', () => {
  const response = duplicateResponse('categories_name_type_key');
  assert.equal(response.statusCode, 409);
  assert.equal(response.body.message, 'This record already exists.');
});

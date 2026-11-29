# Dashboard direct-to-S3 image upload

The dashboard uploads images directly from the browser to Amazon S3 using `ReactS3.uploadFile(file, config)`. The returned `response.location` is then sent to the existing authenticated backend endpoint and stored on the MongoDB user record.

The dashboard has two independent forms:

- Government-issued ID: uploads one image, then sends its S3 URL as `passportUrl` to `POST /registeration/:token`.
- Profile photo: uploads one image, then sends its S3 URL as `profilePhotoUrl` to `POST /pofilephoto/:token`.

Only one upload can run at a time. Each URL is saved independently, so a failure in one upload does not prevent the other image from being uploaded later. The backend does not receive image bytes.

## Frontend configuration

Copy `.env.example` to `.env` and fill in the five `REACT_APP_AWS_*` values. Restart the React dev server after changing environment variables. The `react-s3` dependency is already present in this project.

## AWS bucket CORS

Allow the deployed frontend origin to perform `PUT` requests to the bucket and expose the `ETag` response header as required by your bucket setup. Keep allowed origins restricted to your real app domains.

## Important security note

This is the browser-side credential pattern requested. `REACT_APP_*` values are embedded in the public frontend bundle and are extractable by users. Use a dedicated IAM access key restricted to the required bucket/prefix and only the necessary S3 permissions (at minimum, the required `s3:PutObject` access); do not use an administrator/root key. For production, a backend-issued presigned URL or temporary AWS credentials are safer. Rotate any key that has previously been exposed.

use std::io::Cursor;

use axum::{
    extract::{Multipart, Path, Query, State},
    http::{HeaderMap, StatusCode, header},
};
use image::{ImageFormat, ImageReader, Limits, imageops::FilterType};
use sea_orm::{ConnectionTrait, DbBackend, Statement};
use serde::Deserialize;

use crate::auth::{ApiError, AuthState, parse_user_id};

const MAX_SIZE: u32 = 512;

fn internal_error() -> ApiError {
    (StatusCode::INTERNAL_SERVER_ERROR, "Internal server error")
}

fn invalid_image() -> ApiError {
    (StatusCode::BAD_REQUEST, "Invalid or unsupported image")
}

fn normalize_image(bytes: &[u8]) -> Result<Vec<u8>, ApiError> {
    let mut reader = ImageReader::new(Cursor::new(bytes))
        .with_guessed_format()
        .map_err(|_| invalid_image())?;
    let mut limits = Limits::default();
    limits.max_image_width = Some(8192);
    limits.max_image_height = Some(8192);
    limits.max_alloc = Some(128 * 1024 * 1024);
    reader.limits(limits);
    let image = reader.decode().map_err(|_| invalid_image())?;
    let side = image.width().min(image.height());
    if side == 0 {
        return Err(invalid_image());
    }
    let image = image.crop_imm(
        (image.width() - side) / 2,
        (image.height() - side) / 2,
        side,
        side,
    );
    let image = if side > MAX_SIZE {
        image.resize_exact(MAX_SIZE, MAX_SIZE, FilterType::Lanczos3)
    } else {
        image
    };
    let mut output = Cursor::new(Vec::new());
    image
        .write_to(&mut output, ImageFormat::Png)
        .map_err(|error| {
            tracing::error!(%error, "Could not encode profile picture");
            internal_error()
        })?;
    Ok(output.into_inner())
}

pub async fn upload(
    State(state): State<AuthState>,
    Path(id): Path<String>,
    headers: HeaderMap,
    mut multipart: Multipart,
) -> Result<StatusCode, ApiError> {
    let user = state.authenticate(&headers).await?;
    let id = user.authorized_id(&id)?;
    if !state.user_exists(id).await? {
        return Err((StatusCode::NOT_FOUND, "User not found"));
    }
    let mut picture = None;
    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|error| (error.status(), "Invalid multipart upload"))?
    {
        if field.name() != Some("picture") || picture.is_some() {
            return Err((StatusCode::BAD_REQUEST, "Expected one picture field"));
        }
        picture = Some(
            field
                .bytes()
                .await
                .map_err(|error| (error.status(), "Invalid multipart upload"))?,
        );
    }
    let bytes = picture.ok_or((StatusCode::BAD_REQUEST, "Missing picture field"))?;
    let output = tokio::task::spawn_blocking(move || normalize_image(&bytes))
        .await
        .map_err(|_| internal_error())??;
    let statement = Statement::from_sql_and_values(
        DbBackend::Sqlite,
        "UPDATE users SET profile_picture = ? WHERE id = ?",
        [output.into(), id.into()],
    );
    let result = state.database().execute(statement).await.map_err(|error| {
        tracing::error!(%error, "Could not save profile picture");
        internal_error()
    })?;
    if result.rows_affected() == 0 {
        return Err((StatusCode::NOT_FOUND, "User not found"));
    }
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct PictureQuery {
    size: Option<u32>,
}

pub async fn get(
    State(state): State<AuthState>,
    Path(id): Path<String>,
    Query(query): Query<PictureQuery>,
    headers: HeaderMap,
) -> Result<([(header::HeaderName, &'static str); 2], Vec<u8>), ApiError> {
    let id = if id == "me" {
        state.authenticate(&headers).await?.authorized_id(&id)?
    } else {
        parse_user_id(&id)?
    };
    if query
        .size
        .is_some_and(|size| !(1..=MAX_SIZE).contains(&size))
    {
        return Err((StatusCode::BAD_REQUEST, "Size must be between 1 and 512"));
    }
    let statement = Statement::from_sql_and_values(
        DbBackend::Sqlite,
        "SELECT profile_picture FROM users WHERE id = ?",
        [id.into()],
    );
    let row = state
        .database()
        .query_one(statement)
        .await
        .map_err(|error| {
            tracing::error!(%error, "Could not read profile picture");
            internal_error()
        })?
        .ok_or((StatusCode::NOT_FOUND, "User not found"))?;
    let bytes: Option<Vec<u8>> = row.try_get("", "profile_picture").map_err(|error| {
        tracing::error!(%error, "Could not read profile picture data");
        internal_error()
    })?;
    let bytes = bytes.ok_or((StatusCode::NOT_FOUND, "Profile picture not found"))?;
    let bytes = if let Some(size) = query.size {
        tokio::task::spawn_blocking(move || {
            let image =
                image::load_from_memory_with_format(&bytes, ImageFormat::Png).map_err(|error| {
                    tracing::error!(%error, "Could not decode stored profile picture");
                    internal_error()
                })?;
            if image.width() <= size {
                return Ok(bytes);
            }
            let image = image.resize_exact(size, size, FilterType::Lanczos3);
            let mut output = Cursor::new(Vec::new());
            image
                .write_to(&mut output, ImageFormat::Png)
                .map_err(|error| {
                    tracing::error!(%error, "Could not resize profile picture");
                    internal_error()
                })?;
            Ok(output.into_inner())
        })
        .await
        .map_err(|_| internal_error())??
    } else {
        bytes
    };
    Ok((
        [
            (header::CONTENT_TYPE, "image/png"),
            (header::CACHE_CONTROL, "no-cache"),
        ],
        bytes,
    ))
}

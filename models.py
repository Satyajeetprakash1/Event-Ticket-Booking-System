from datetime import datetime, timezone
from decimal import Decimal
from typing import Annotated, Literal
from pydantic import AwareDatetime, BaseModel, Field, StringConstraints, StrictInt

Text = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)
]
Price = Annotated[Decimal, Field(ge=0, max_digits=9, decimal_places=2)]
Count = Annotated[StrictInt, Field(gt=0, le=1000000)]


def utc(value=None):
    return (
        (value or datetime.now(timezone.utc))
        .astimezone(timezone.utc)
        .isoformat(timespec="microseconds")
    )


class Edit(BaseModel, extra="forbid"):
    venue_type: Literal["indoor", "ground", "stadium"] = None
    country: Text = None
    city: Text = None
    latitude: float = Field(default=None, ge=-90, le=90)
    longitude: float = Field(default=None, ge=-180, le=180)
    code: Text = None
    name: Text = None
    venue: Text = None
    category: Text = None
    starts_at: AwareDatetime = None
    price: Price = None
    seats: StrictInt = Field(default=None, ge=0, le=1000000)

    def values(self):
        data = self.model_dump(exclude_unset=True)
        if "starts_at" in data:
            data["starts_at"] = utc(self.starts_at)
        if "code" in data:
            data["code"] = self.code.upper()
        if "price" in data:
            data["cents"] = int(data.pop("price") * 100)
        return data


class Event(Edit):
    code: Text
    name: Text
    venue: Text
    category: Text
    starts_at: AwareDatetime
    price: Price
    seats: StrictInt = Field(ge=0, le=1000000)


class Add(BaseModel):
    seats: Count


class Purchase(BaseModel):
    payment_method: (
        Literal["UPI", "Card", "Pay later", "Gift card", "Wallet"] | None
    ) = None
    quoted_price: Price | None = None
    quoted_currency: str | None = None
    tickets: Count
    seat_ids: list[Annotated[StrictInt, Field(gt=0)]] | None = None

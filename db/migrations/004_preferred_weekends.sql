-- weekends now holds every weekend a responder can make, in date order.
-- preferred holds up to three favorites from those, top choice first.
-- Null on answers saved before this change, when weekends was the ranked list.
ALTER TABLE ballots ADD COLUMN IF NOT EXISTS preferred date[];

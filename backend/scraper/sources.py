from dataclasses import dataclass
from typing import Literal
 
Method = Literal["jsonld", "ical"]
 
 
@dataclass(frozen=True)
class Source:
    name: str
    url: str
    method: Method
 
 
SOURCES: list[Source] = []
 